/*
 * Teste de ponta a ponta das rotas públicas (webhook de leads e cron de SLA).
 * Sobe o build de produção numa porta livre, com banco temporário e segredos de teste
 * gerados na hora (não usa o .data nem o token real), faz as chamadas HTTP, desliga
 * o servidor e confere no banco o que ficou gravado.
 *
 * Rodar: npm run build && npm run test:webhook
 */
import assert from "node:assert/strict"
import { spawn, spawnSync } from "node:child_process"
import { createHmac, randomBytes } from "node:crypto"
import { createWriteStream, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { createServer } from "node:net"
import os from "node:os"
import path from "node:path"

const raiz = process.cwd()
if (!existsSync(path.join(raiz, ".next", "BUILD_ID"))) {
  console.error("Rode npm run build antes deste teste.")
  process.exit(1)
}

const dir = mkdtempSync(path.join(os.tmpdir(), "rd-crm-webhook-"))
const segredo = () => randomBytes(18).toString("base64url")
const env = {
  PGLITE_DATA_DIR: path.join(dir, "pglite"),
  ARQUIVOS_DIR: path.join(dir, "arquivos"),
  RD_AGENDADOR: "desligado",
  RD_ADMIN_EMAIL: "", // não cria a conta do .env.local no banco de teste
  WEBHOOK_TOKEN: segredo(),
  META_APP_SECRET: segredo(),
  META_VERIFY_TOKEN: segredo(),
  CRON_SECRET: segredo(),
}
Object.assign(process.env, env)

const portaLivre = () =>
  new Promise<number>((ok) => {
    const srv = createServer().listen(0, () => {
      const { port } = srv.address() as { port: number }
      srv.close(() => ok(port))
    })
  })

let passaram = 0
const falhas: string[] = []
async function caso(nome: string, fn: () => unknown) {
  try {
    await fn()
    passaram++
  } catch (e) {
    falhas.push(`✗ ${nome}\n    ${e instanceof Error ? e.message.split("\n")[0] : String(e)}`)
  }
}

async function main() {
  const porta = await portaLivre()
  const base = `http://127.0.0.1:${porta}`
  const log = path.join(dir, "servidor.log")
  const saida = createWriteStream(log)
  const servidor = spawn(process.execPath, [path.join(raiz, "node_modules", "next", "dist", "bin", "next"), "start", "-p", String(porta)], {
    cwd: raiz,
    env: { ...process.env, ...env, NODE_ENV: "production" },
    stdio: ["ignore", "pipe", "pipe"],
  })
  servidor.stdout.pipe(saida)
  servidor.stderr.pipe(saida)
  const desligar = () => {
    if (servidor.exitCode !== null) return
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(servidor.pid), "/T", "/F"], { stdio: "ignore" })
    else servidor.kill("SIGTERM")
  }

  try {
    // Espera o servidor responder (a primeira chamada cria o banco e os dados de exemplo).
    const limite = Date.now() + 90_000
    for (;;) {
      try {
        if ((await fetch(`${base}/login`)).ok) break
      } catch {}
      if (Date.now() > limite || servidor.exitCode !== null) throw new Error(`Servidor não subiu. Log:\n${readFileSync(log, "utf8").slice(-2000)}`)
      await new Promise((r) => setTimeout(r, 500))
    }

    const url = `${base}/api/webhooks/leads`
    const json = (corpo: unknown, cabecalhos: Record<string, string> = {}) =>
      fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...cabecalhos }, body: JSON.stringify(corpo), redirect: "manual" })
    const comToken = { Authorization: `Bearer ${env.WEBHOOK_TOKEN}` }

    /* ─── Formato genérico (landing pages, Make, Zapier) ─────────────── */

    await caso("CORS para formulário em outro domínio", async () => {
      const r = await fetch(url, { method: "OPTIONS" })
      assert.equal(r.status, 204)
      assert.match(r.headers.get("access-control-allow-headers") ?? "", /X-RD-Token/)
    })
    await caso("sem token → 401", async () => {
      assert.equal((await json({ nome: "Sem Token", telefone: "65981230009" })).status, 401)
    })
    await caso("token errado → 401", async () => {
      assert.equal((await json({ nome: "Token Errado", telefone: "65981230009" }, { Authorization: "Bearer errado" })).status, 401)
    })
    await caso("lead da landing page com código do imóvel", async () => {
      const r = await json(
        {
          nome: "Landing Teste",
          telefone: "(65) 98123-0002",
          email: "lp@exemplo.com.br",
          imovel: "SUP-ITA-14",
          mensagem: "Quero agendar uma visita.",
          pagina: "https://rd.exemplo/supremo",
          utm_source: "instagram",
          utm_campaign: "supremo-out",
          consentimento: true,
        },
        comToken,
      )
      assert.equal(r.status, 200)
      assert.deepEqual(await r.json(), { ok: true, status: "processado", imovelIdentificado: true })
    })
    await caso("mesmo telefone pelo X-RD-Token vira nova conversão", async () => {
      const r = await json({ nome: "Landing Teste", telefone: "+55 65 98123-0002" }, { "X-RD-Token": env.WEBHOOK_TOKEN })
      assert.equal(r.status, 200)
    })
    await caso("formulário HTML puro com token no corpo redireciona para a página de obrigado", async () => {
      const corpo = new URLSearchParams({
        nome: "Form Teste",
        telefone: "65981230003",
        token: env.WEBHOOK_TOKEN,
        redirect: "https://rd.exemplo/obrigado",
        consentimento: "on",
        mensagem: "Casa no Alphaville Cuiabá II",
      })
      const r = await fetch(url, { method: "POST", body: corpo, redirect: "manual" })
      assert.equal(r.status, 303)
      assert.equal(r.headers.get("location"), "https://rd.exemplo/obrigado")
    })
    await caso("campo-armadilha preenchido (robô) é aceito e descartado", async () => {
      const r = await json({ nome: "Robô", telefone: "65981230004", website: "spam.example" }, comToken)
      assert.equal(r.status, 200)
    })
    await caso("telefone inválido → 422 com o motivo", async () => {
      const r = await json({ nome: "Telefone Ruim", telefone: "123" }, comToken)
      assert.equal(r.status, 422)
      assert.match(((await r.json()) as { erro: string }).erro, /Telefone inválido/)
    })
    await caso("corpo que não é JSON nem formulário → 415", async () => {
      const r = await fetch(url, { method: "POST", headers: { "Content-Type": "text/plain", ...comToken }, body: "oi" })
      assert.equal(r.status, 415)
    })

    /* ─── Meta Lead Ads ──────────────────────────────────────────────── */

    const corpoMeta = JSON.stringify({
      object: "page",
      entry: [
        {
          id: "PAGINA",
          time: Math.floor(Date.now() / 1000),
          changes: [
            {
              field: "leadgen",
              value: {
                leadgen_id: "LG-TESTE-1",
                form_id: "FORM-1",
                page_id: "PAGINA",
                created_time: Math.floor(Date.now() / 1000),
                field_data: [
                  { name: "full_name", values: ["Meta Teste"] },
                  { name: "phone_number", values: ["+5565981230001"] },
                  { name: "email", values: ["meta@exemplo.com.br"] },
                  { name: "qual_imovel", values: ["Casa Alphaville Cuiabá II"] },
                ],
              },
            },
          ],
        },
      ],
    })
    const assinar = (corpo: string) => `sha256=${createHmac("sha256", env.META_APP_SECRET).update(corpo).digest("hex")}`
    const meta = (corpo: string, assinatura: string) =>
      fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "X-Hub-Signature-256": assinatura }, body: corpo })

    await caso("Meta: verificação do webhook (hub.challenge)", async () => {
      const ok = await fetch(`${url}?hub.mode=subscribe&hub.verify_token=${env.META_VERIFY_TOKEN}&hub.challenge=8231`)
      assert.equal(ok.status, 200)
      assert.equal(await ok.text(), "8231")
      assert.equal((await fetch(`${url}?hub.mode=subscribe&hub.verify_token=errado&hub.challenge=1`)).status, 403)
    })
    await caso("Meta: assinatura inválida → 401", async () => {
      assert.equal((await meta(corpoMeta, assinar(`${corpoMeta} `))).status, 401)
    })
    await caso("Meta: lead assinado é gravado (e o reenvio não duplica)", async () => {
      assert.equal((await meta(corpoMeta, assinar(corpoMeta))).status, 200)
      assert.equal((await meta(corpoMeta, assinar(corpoMeta))).status, 200)
    })

    /* ─── Rotas protegidas ───────────────────────────────────────────── */

    await caso("cron de SLA exige o segredo", async () => {
      assert.equal((await fetch(`${base}/api/cron/sla`)).status, 401)
      assert.equal((await fetch(`${base}/api/cron/sla`, { headers: { Authorization: "Bearer errado" } })).status, 401)
      const r = await fetch(`${base}/api/cron/sla`, { headers: { Authorization: `Bearer ${env.CRON_SECRET}` } })
      assert.equal(r.status, 200)
      assert.equal(((await r.json()) as { ok: boolean }).ok, true)
    })
    await caso("exportação e documentos exigem login", async () => {
      for (const rota of ["/api/exportar/leads?formato=csv", "/api/arquivos/00000000-0000-0000-0000-000000000000"]) {
        const r = await fetch(`${base}${rota}`, { redirect: "manual" })
        assert.ok([302, 303, 307].includes(r.status), `${rota}: ${r.status}`)
        assert.match(r.headers.get("location") ?? "", /\/login/)
      }
    })
    await caso("limite por IP: a 31ª chamada no minuto recebe 429", async () => {
      const ip = { "X-Forwarded-For": "203.0.113.9" }
      const status: number[] = []
      for (let i = 0; i < 31; i++) status.push((await json({ nome: "Rajada", telefone: "65981230010" }, ip)).status)
      assert.deepEqual([...new Set(status.slice(0, 30))], [401])
      assert.equal(status[30], 429)
    })
  } finally {
    desligar()
    await new Promise((r) => setTimeout(r, 1500)) // o PGlite precisa ser liberado antes de reabrir
  }

  /* ─── O que ficou no banco ─────────────────────────────────────────── */

  const { and, eq } = await import("drizzle-orm")
  const { getDb } = await import("../src/db/client")
  const s = await import("../src/db/schema")
  const db = await getDb()
  const porTelefone = async (tel: string) => {
    const [lead] = await db.select().from(s.leads).where(eq(s.leads.telefone, tel))
    const ops = lead ? await db.select().from(s.oportunidades).where(eq(s.oportunidades.leadId, lead.id)) : []
    return { lead, ops }
  }
  const imovel = async (codigo: string) => (await db.select().from(s.imoveis).where(eq(s.imoveis.codigo, codigo)))[0]!.id

  await caso("banco: lead da landing page com imóvel, UTM e consentimento", async () => {
    const { lead, ops } = await porTelefone("+5565981230002")
    assert.ok(lead, "lead gravado")
    assert.equal(ops.length, 1, "a conversão repetida não criou outro card")
    assert.equal(ops[0]!.imovelId, await imovel("SUP-ITA-14"))
    assert.equal(ops[0]!.origem, "landing_page")
    assert.equal(ops[0]!.origemDetalhe?.utm?.utm_campaign, "supremo-out")
    assert.ok(lead.consentimentoEm, "consentimento registrado")
    const hist = await db.select().from(s.interacoes).where(eq(s.interacoes.oportunidadeId, ops[0]!.id))
    assert.ok(hist.some((h) => h.descricao.startsWith("Nova conversão")))
  })
  await caso("banco: formulário HTML com imóvel reconhecido pelo condomínio", async () => {
    const { lead, ops } = await porTelefone("+5565981230003")
    assert.ok(lead?.consentimentoEm)
    assert.equal(ops[0]?.imovelId, await imovel("ALP-CBA-07"))
  })
  await caso("banco: robô e chamadas sem token não viraram lead", async () => {
    for (const tel of ["+5565981230004", "+5565981230009", "+5565981230010"]) assert.equal((await porTelefone(tel)).lead, undefined, tel)
  })
  await caso("banco: lead do Meta uma vez só, com imóvel pela resposta do formulário", async () => {
    const { lead, ops } = await porTelefone("+5565981230001")
    assert.equal(lead?.nome, "Meta Teste")
    assert.equal(ops.length, 1)
    assert.equal(ops[0]!.origem, "meta_form")
    assert.equal(ops[0]!.imovelId, await imovel("ALP-CBA-07"))
    assert.ok(lead!.consentimentoEm)
    const eventos = await db
      .select()
      .from(s.webhookEventos)
      .where(and(eq(s.webhookEventos.fonte, "meta"), eq(s.webhookEventos.externoId, "LG-TESTE-1")))
    assert.equal(eventos.length, 1)
    assert.equal(eventos[0]!.status, "processado")
  })
  await caso("banco: telefone inválido ficou no registro de eventos com o erro", async () => {
    const erros = await db.select().from(s.webhookEventos).where(eq(s.webhookEventos.status, "erro"))
    assert.ok(erros.some((e) => e.erro?.includes("Telefone inválido")))
  })

  const total = passaram + falhas.length
  if (falhas.length) {
    console.error(`${falhas.length} de ${total} casos falharam:\n${falhas.join("\n")}\n\nLog do servidor: ${log}`)
    process.exitCode = 1
  } else console.log(`ok — ${total} casos do webhook e das rotas públicas`)
}

main()
  .catch((e) => {
    console.error("FALHOU:", e)
    process.exitCode = 1
  })
  .finally(() => {
    if (!process.exitCode) rmSync(dir, { recursive: true, force: true })
    process.exit()
  })
