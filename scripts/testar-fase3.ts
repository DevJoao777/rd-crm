/*
 * Testes das regras da Fase 3, num banco temporário (não toca no .data).
 * Rodar: npm run test:fase3
 *
 * Cobre: comparação com o valor anunciado · períodos, mediana e conversão do painel ·
 * propostas (etapa, substituição, contraproposta, aceite, recusa) · seed com propostas ·
 * números do painel e custo por lead.
 */
import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"

const dir = mkdtempSync(path.join(os.tmpdir(), "rd-crm-fase3-"))
process.env.PGLITE_DATA_DIR = dir
process.env.ARQUIVOS_DIR = path.join(dir, "arquivos")
process.env.RD_ADMIN_EMAIL = ""

// Começa como falha: se uma transação travar e o processo sair sozinho, o teste não passa em silêncio.
process.exitCode = 1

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
  const dom = await import("../src/lib/domain")
  const painel = await import("../src/lib/dashboard")
  const ex = await import("../src/lib/expediente")

  /* ─── Funções puras ─────────────────────────────────────────────── */

  await caso("comparação com o anunciado", () => {
    assert.equal(dom.textoComparacao(2_600_000, 2_800_000), "7,1% abaixo do anunciado")
    assert.equal(dom.textoComparacao(2_856_000, 2_800_000), "2% acima do anunciado")
    assert.equal(dom.textoComparacao(2_800_000, 2_800_000), "igual ao anunciado")
  })
  await caso("períodos são meses inteiros em Cuiabá", () => {
    const agora = ex.dataHoraCuiaba("2026-10-15", "10:00")
    const mes = painel.intervaloPeriodo("mes", agora)
    assert.equal(mes.inicio.toISOString(), ex.dataHoraCuiaba("2026-10-01", "00:00").toISOString())
    assert.equal(mes.fim.toISOString(), ex.dataHoraCuiaba("2026-11-01", "00:00").toISOString())
    assert.deepEqual(mes.meses, ["2026-10-01"])
    assert.equal(mes.anterior.inicio.toISOString(), ex.dataHoraCuiaba("2026-09-01", "00:00").toISOString())
    const tri = painel.intervaloPeriodo("trimestre", agora)
    assert.deepEqual(tri.meses, ["2026-08-01", "2026-09-01", "2026-10-01"])
    assert.equal(tri.anterior.inicio.toISOString(), ex.dataHoraCuiaba("2026-05-01", "00:00").toISOString())
    const jan = painel.intervaloPeriodo("mes_anterior", ex.dataHoraCuiaba("2026-01-10", "10:00"))
    assert.deepEqual(jan.meses, ["2025-12-01"])
    assert.equal(painel.intervaloPeriodo("ano", agora).meses.length, 12)
  })
  await caso("mediana", () => {
    assert.equal(painel.mediana([]), null)
    assert.equal(painel.mediana([9, 1, 5]), 5)
    assert.equal(painel.mediana([1, 2, 3, 10]), 2.5)
  })
  await caso("conversão: etapa pulada conta como alcançada; perdido fica na mais alta", () => {
    const r = painel.alcancePorEtapa([
      ["novo"],
      ["perdido", "primeiro_contato", "qualificado"],
      ["proposta", "qualificado"], // pulou as visitas
      ["ganho"],
    ])
    const n = Object.fromEntries(r.map((x) => [x.etapa, x.chegaram]))
    assert.equal(n.novo, 4)
    assert.equal(n.qualificado, 3)
    assert.equal(n.visita_realizada, 2)
    assert.equal(n.proposta, 2)
    assert.equal(n.ganho, 1)
  })

  /* ─── Banco temporário com os dados de exemplo ──────────────────── */

  const { and, eq, inArray } = await import("drizzle-orm")
  const { getDb } = await import("../src/db/client")
  const s = await import("../src/db/schema")
  const d = await import("../src/server/dominio")
  const q = await import("../src/server/queries")
  const db = await getDb()

  const [admin] = await db.select().from(s.usuarios).where(eq(s.usuarios.email, "socio@rd.local"))
  const autor = { id: admin!.id, nome: admin!.nome, papel: admin!.papel }
  const op = async (id: string) => (await db.select().from(s.oportunidades).where(eq(s.oportunidades.id, id)))[0]!
  // Lê o card antes de abrir a transação: o PGlite tem uma conexão só, e a transação a ocupa.
  const comOp = async <T,>(opId: string, fn: (tx: Parameters<Parameters<typeof db.transaction>[0]>[0], o: Awaited<ReturnType<typeof op>>) => Promise<T>) => {
    const o = await op(opId)
    return db.transaction((tx) => fn(tx, o))
  }
  const props = (id: string) => db.select().from(s.propostas).where(eq(s.propostas.oportunidadeId, id))
  const [imovel] = await db.select().from(s.imoveis).where(eq(s.imoveis.codigo, "SUP-ITA-14"))

  await caso("seed traz propostas coerentes com a etapa", async () => {
    const todas = await db
      .select({ status: s.propostas.status, etapa: s.oportunidades.etapa })
      .from(s.propostas)
      .innerJoin(s.oportunidades, eq(s.oportunidades.id, s.propostas.oportunidadeId))
    assert.ok(todas.length > 0)
    for (const p of todas) {
      const esperado = p.etapa === "proposta" ? "aberta" : p.etapa === "negociacao" ? "contraproposta" : "aceita"
      assert.equal(p.status, esperado, p.etapa)
    }
  })

  // Card novo, qualificado, para o fluxo completo
  const entrada = await db.transaction((tx) =>
    d.registrarEntradaLead(tx, { nome: "Helena Teste", telefone: "+5565981239001", origem: "meta_form", origemDetalhe: { campanha: "Supremo Out" }, imovelId: imovel!.id }, d.SISTEMA),
  )
  const id = entrada.oportunidadeId
  await comOp(id, (tx, o) => d.aplicarMudancaEtapa(tx, autor, o, "qualificado"))

  await caso("registrar proposta leva o card para Proposta e grava o anunciado do dia", async () => {
    const atual = await op(id)
    const p = await db.transaction((tx) => d.registrarProposta(tx, autor, atual, { valor: 2_600_000, formaPagamento: "a_vista" }))
    assert.equal(p.valorAnunciado, imovel!.valorAnunciado)
    assert.equal((await op(id)).etapa, "proposta")
    const hist = await db.select().from(s.interacoes).where(and(eq(s.interacoes.oportunidadeId, id), eq(s.interacoes.tipo, "proposta")))
    assert.ok(hist.some((h) => h.descricao.includes("abaixo do anunciado")))
    const cobrar = await db.select().from(s.tarefas).where(eq(s.tarefas.oportunidadeId, id))
    assert.ok(cobrar.some((t) => t.titulo === "Cobrar retorno da proposta"), "cadência da etapa Proposta")
  })
  await caso("nova proposta substitui a que estava em jogo", async () => {
    const atual = await op(id)
    await db.transaction((tx) => d.registrarProposta(tx, autor, atual, { valor: 2_650_000 }))
    const ps = await props(id)
    assert.equal(ps.filter((p) => dom.PROPOSTA_EM_ABERTO.includes(p.status)).length, 1)
    assert.equal(ps.filter((p) => p.status === "substituida").length, 1)
  })
  await caso("contraproposta leva para Negociação", async () => {
    const [aberta] = (await props(id)).filter((p) => p.status === "aberta")
    await comOp(id, (tx, o) => d.responderProposta(tx, autor, aberta!, o, { acao: "contraproposta", valor: 2_720_000 }))
    assert.equal((await op(id)).etapa, "negociacao")
    const [p] = await db.select().from(s.propostas).where(eq(s.propostas.id, aberta!.id))
    assert.equal(p!.status, "contraproposta")
    assert.equal(p!.valorContraproposta, 2_720_000)
  })
  await caso("aceite fecha pelo valor da contraproposta e o card vai para Ganho", async () => {
    const [emJogo] = (await props(id)).filter((p) => p.status === "contraproposta")
    await comOp(id, (tx, o) => d.responderProposta(tx, autor, emJogo!, o, { acao: "aceita" }))
    const [p] = await db.select().from(s.propostas).where(eq(s.propostas.id, emJogo!.id))
    assert.equal(p!.status, "aceita")
    assert.equal(p!.valorFechado, 2_720_000)
    assert.equal((await op(id)).etapa, "ganho")
  })
  await caso("recusa não mexe na etapa", async () => {
    const outra = await db.transaction((tx) =>
      d.registrarEntradaLead(tx, { nome: "Ivo Teste", telefone: "+5565981239002", origem: "whatsapp", imovelId: imovel!.id }, d.SISTEMA),
    )
    const p = await comOp(outra.oportunidadeId, (tx, o) => d.registrarProposta(tx, autor, o, { valor: 2_000_000 }))
    await comOp(outra.oportunidadeId, (tx, o) => d.responderProposta(tx, autor, p, o, { acao: "recusada", motivo: "Muito abaixo" }))
    assert.equal((await op(outra.oportunidadeId)).etapa, "proposta")
    const [r] = await db.select().from(s.propostas).where(eq(s.propostas.id, p.id))
    assert.equal(r!.motivoRecusa, "Muito abaixo")
  })

  await caso("painel: números do mês e custo por lead por campanha", async () => {
    const z = new Date()
    const mes = painel.intervaloPeriodo("mes", z).meses[0]!
    await db.insert(s.investimentos).values({ mes, origem: "meta_form", campanha: "supremo out", valor: 1_000 })
    const u = { id: admin!.id, nome: admin!.nome, email: admin!.email, papel: admin!.papel }
    const r = await q.getDashboard(u, "mes")
    assert.ok(r.leads.total >= 2)
    assert.equal(r.funil[0]!.chegaram, r.leads.total, "todo lead do período começa em Novo")
    assert.ok(r.ganhos.n >= 1 && r.ganhos.valor >= 2_720_000)
    const linha = r.custo!.linhas.find((l) => l.campanha.toLowerCase() === "supremo out")!
    assert.equal(linha.leads, 1, "campanha bate sem diferenciar maiúsculas")
    assert.equal(linha.cpl, 1_000)
    assert.equal(linha.ganhos, 1)
    const corretor = (await db.select().from(s.usuarios).where(inArray(s.usuarios.papel, ["corretor"])))[0]!
    const rc = await q.getDashboard({ id: corretor.id, nome: corretor.nome, email: corretor.email, papel: corretor.papel }, "mes")
    assert.equal(rc.custo, null, "corretor não vê investimento")
  })

  const total = passaram + falhas.length
  if (falhas.length) {
    console.error(`${falhas.length} de ${total} casos falharam:\n${falhas.join("\n")}`)
    process.exitCode = 1
  } else {
    console.log(`ok — ${total} casos da Fase 3`)
    process.exitCode = 0
  }
}

main()
  .catch((e) => {
    console.error("FALHOU:", e)
    process.exitCode = 1
  })
  .finally(() => rmSync(dir, { recursive: true, force: true }))
