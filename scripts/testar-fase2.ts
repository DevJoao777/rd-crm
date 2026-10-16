/*
 * Testes das regras da Fase 2, num banco temporário (não toca no .data).
 * Rodar: npm run test:fase2
 *
 * Cobre: expediente, dias úteis e datas de planilha · reconhecimento do imóvel ·
 * CSV do Excel · modelos de mensagem · webhook do Meta (assinatura e campos) ·
 * entrada de leads externos (deduplicação, idempotência, imóvel a definir,
 * mapeamento de campanha, reativação) · cadências · confirmação de visita · SLA.
 */
import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import { mkdtempSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import type { Etapa } from "../src/db/schema"

const dir = mkdtempSync(path.join(os.tmpdir(), "rd-crm-fase2-"))
process.env.PGLITE_DATA_DIR = dir
process.env.ARQUIVOS_DIR = path.join(dir, "arquivos")
process.env.RD_ADMIN_EMAIL = ""
process.env.META_APP_SECRET = "segredo-de-teste"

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
  const { TZDate } = await import("@date-fns/tz")
  const ex = await import("../src/lib/expediente")
  const { detectarImovelNoTexto } = await import("../src/lib/identificacao")
  const csv = await import("../src/lib/csv")
  const msg = await import("../src/lib/mensagens")
  const meta = await import("../src/server/meta")

  const em = (data: string, hora: string) => ex.dataHoraCuiaba(data, hora)
  const iso = (d: Date | null | undefined) => d?.toISOString() ?? null
  const cuiaba = (d: Date) => new TZDate(d.getTime(), ex.TZ)

  /* ─── Expediente e datas ─────────────────────────────────────────── */

  await caso("expediente: seg–sex, 8h–18h, Cuiabá", () => {
    assert.equal(ex.dentroDoExpediente(em("2026-10-14", "08:00")), true)
    assert.equal(ex.dentroDoExpediente(em("2026-10-14", "18:00")), false)
    assert.equal(ex.dentroDoExpediente(em("2026-10-17", "10:00")), false, "sábado")
    assert.equal(iso(ex.proximaAbertura(em("2026-10-16", "23:00"))), iso(em("2026-10-19", "08:00")))
  })
  await caso("SLA conta só minutos de expediente", () => {
    const sexta23h = em("2026-10-16", "23:00")
    assert.equal(ex.estadoSla(sexta23h, null, em("2026-10-19", "08:04")).tipo, "atencao")
    const r = ex.estadoSla(sexta23h, null, em("2026-10-19", "08:06"))
    assert.equal(r.tipo, "estourado")
    assert.equal("foraDoExpediente" in r && r.foraDoExpediente, true)
  })
  await caso("D+1 útil a partir de sexta cai na segunda", () => {
    assert.equal(iso(ex.adicionarDiasUteis(em("2026-10-16", "15:00"), 1, 10)), iso(em("2026-10-19", "10:00")))
  })
  await caso("D+3 úteis a partir de quarta pula o fim de semana", () => {
    assert.equal(iso(ex.adicionarDiasUteis(em("2026-10-14", "09:00"), 3, 10)), iso(em("2026-10-19", "10:00")))
  })
  await caso("D+15 úteis", () => {
    assert.equal(ex.diaIso(ex.adicionarDiasUteis(em("2026-10-14", "09:00"), 15, 10)), "2026-11-04")
  })
  await caso("vencimento nunca cai no fim de semana", () => {
    assert.equal(iso(ex.adicionarDiasUteis(em("2026-10-17", "08:00"), 0, 10)), iso(em("2026-10-19", "10:00")))
  })
  await caso("mesmo dia com horário já passado vira daqui a 1 hora", () => {
    const base = em("2026-10-14", "15:00")
    assert.equal(ex.adicionarDiasUteis(base, 0, 10).getTime(), base.getTime() + 3_600_000)
  })
  await caso("véspera útil de uma segunda é a sexta", () => {
    assert.equal(iso(ex.diaUtilAnterior(em("2026-10-19", "15:00"), 10)), iso(em("2026-10-16", "10:00")))
  })
  await caso("datas de planilha", () => {
    assert.equal(iso(ex.interpretarData("14/10/2026 09:30")), iso(em("2026-10-14", "09:30")))
    assert.equal(iso(ex.interpretarData("2026-10-14")), iso(em("2026-10-14", "09:00")))
    assert.equal(iso(ex.interpretarData("5/1/26")), iso(em("2026-01-05", "09:00")))
    assert.equal(ex.interpretarData("31/02/2026"), null, "31/02 não vira 03/03")
    assert.equal(ex.interpretarData("ontem"), null)
    assert.equal(ex.interpretarData(""), null)
  })

  /* ─── Reconhecimento do imóvel ───────────────────────────────────── */

  const imoveis = [
    { id: "sup", codigo: "SUP-ITA-14", titulo: "Casa Supremo Itália", condominio: "Supremo Itália", status: "ativo" },
    { id: "alp", codigo: "ALP-CBA-07", titulo: "Casa Alphaville Cuiabá II", condominio: "Alphaville Cuiabá II", status: "ativo" },
    { id: "flo", codigo: "FLO-CBA-03", titulo: "Residência Florais Cuiabá", condominio: "Florais Cuiabá", status: "ativo" },
    { id: "flo-v", codigo: "FLO-CBA-09", titulo: "Casa Florais Cuiabá", condominio: "Florais Cuiabá", status: "vendido" },
  ]
  const det = (t: string) => detectarImovelNoTexto([t], imoveis)

  await caso("reconhece o código em qualquer caixa", () => {
    const r = det("Oi, quero saber da sup-ita-14!")
    assert.equal(r?.imovel.id, "sup")
    assert.equal(r?.por, "codigo")
  })
  await caso("código precisa estar inteiro", () => assert.equal(det("ref SUP-ITA-140"), null))
  await caso("nome do condomínio sem acento", () => assert.equal(det("vi a casa no supremo italia")?.imovel.id, "sup"))
  await caso("título completo", () => assert.equal(det("A Residência Florais Cuiabá ainda está à venda?")?.imovel.id, "flo"))
  await caso("condomínio com um só imóvel à venda (o vendido não conta)", () => assert.equal(det("tem casa no florais cuiaba?")?.imovel.id, "flo"))
  await caso("condomínio com dois imóveis à venda não decide sozinho", () => {
    const dois = [...imoveis, { id: "alp2", codigo: "ALP-CBA-11", titulo: "Casa Alphaville Lote 11", condominio: "Alphaville Cuiabá II", status: "ativo" }]
    assert.equal(detectarImovelNoTexto(["casa no alphaville cuiabá ii"], dois), null)
  })
  await caso("sem pista → imóvel a definir", () => assert.equal(det("Bom dia, quais casas vocês têm?"), null))

  /* ─── CSV do Excel ───────────────────────────────────────────────── */

  await caso("CSV do Excel brasileiro (; e aspas)", () => {
    assert.deepEqual(csv.lerCsv('nome;telefone;obs\r\n"Silva; João";65999990000;"disse ""oi"""\r\n'), [
      ["nome", "telefone", "obs"],
      ["Silva; João", "65999990000", 'disse "oi"'],
    ])
  })
  await caso("CSV com vírgula e linha em branco", () => {
    assert.deepEqual(csv.lerCsv("nome,telefone\n\nAna,6599\n"), [
      ["nome", "telefone"],
      ["Ana", "6599"],
    ])
  })
  await caso("acentos de arquivo salvo no Windows (1252) e BOM", () => {
    assert.equal(csv.decodificarTexto(new Uint8Array([0x53, 0xe3, 0x6f, 0x20, 0x4a, 0x6f, 0xe3, 0x6f])), "São João")
    assert.equal(csv.decodificarTexto(new TextEncoder().encode("﻿nome;cidade")), "nome;cidade")
  })
  await caso("exportação abre certa no Excel (BOM, ; e CRLF) e volta igual", () => {
    const t = csv.escreverCsv(["nome", "obs"], [["Ana", 'disse "oi"; tchau'], [null, 3]])
    assert.equal(t, '﻿nome;obs\r\nAna;"disse ""oi""; tchau"\r\n;3\r\n')
    assert.deepEqual(csv.lerCsv(csv.decodificarTexto(new TextEncoder().encode(t))), [
      ["nome", "obs"],
      ["Ana", 'disse "oi"; tchau'],
      ["", "3"],
    ])
  })

  /* ─── Modelos de mensagem ────────────────────────────────────────── */

  await caso("modelo: variáveis preenchidas e vazias", () => {
    const corpo = "{primeiro_nome}, segue o tour da {imovel}: {link_tour}"
    assert.equal(msg.preencherModelo(corpo, { primeiro_nome: "Ana", imovel: "Casa Supremo Itália", link_tour: "https://tour" }), "Ana, segue o tour da Casa Supremo Itália: https://tour")
    assert.equal(msg.preencherModelo(corpo, { primeiro_nome: "Ana", imovel: "Casa Supremo Itália" }), "Ana, segue o tour da Casa Supremo Itália:")
    assert.deepEqual(msg.variaveisVazias(corpo, { primeiro_nome: "Ana", imovel: "Casa" }), ["link_tour"])
    assert.deepEqual(msg.variaveisDesconhecidas("Oi {nome}, {primeiro_nme}"), ["primeiro_nme"])
  })
  await caso("modelos padrão só usam variáveis que existem", () => {
    for (const m of msg.MODELOS_PADRAO) assert.deepEqual(msg.variaveisDesconhecidas(`${m.assunto ?? ""} ${m.corpo}`), [], m.nome)
  })

  /* ─── Meta Lead Ads ──────────────────────────────────────────────── */

  await caso("assinatura do Meta (X-Hub-Signature-256)", () => {
    const corpo = JSON.stringify({ object: "page", entry: [] })
    const assinatura = `sha256=${createHmac("sha256", "segredo-de-teste").update(corpo).digest("hex")}`
    assert.equal(meta.assinaturaMetaValida(corpo, assinatura), true)
    assert.equal(meta.assinaturaMetaValida(`${corpo} `, assinatura), false, "corpo alterado")
    assert.equal(meta.assinaturaMetaValida(corpo, null), false, "sem cabeçalho")
    assert.equal(meta.assinaturaMetaValida(corpo, "sha256=abc"), false, "assinatura curta")
  })
  await caso("campos do formulário instantâneo", () => {
    const corpo = {
      object: "page",
      entry: [{ id: "1", changes: [{ field: "leadgen", value: { leadgen_id: "L1", form_id: "F1" } }, { field: "feed", value: {} }] }],
    }
    assert.deepEqual(
      meta.mudancasLeadgen(corpo).map((m) => m.leadgen_id),
      ["L1"],
    )
    assert.deepEqual(
      meta.mapearCamposMeta([
        { name: "full_name", values: ["Ana Paula Lima"] },
        { name: "phone_number", values: ["+5565999112233"] },
        { name: "email", values: ["ana@exemplo.com.br"] },
        { name: "Qual o melhor horário?", values: ["Noite"] },
      ]),
      { nome: "Ana Paula Lima", telefone: "+5565999112233", email: "ana@exemplo.com.br", respostas: { "Qual o melhor horário?": "Noite" } },
    )
    assert.equal(meta.mapearCamposMeta([{ name: "first_name", values: ["Ana"] }, { name: "last_name", values: ["Lima"] }]).nome, "Ana Lima")
  })

  /* ─── Entrada de leads (banco temporário com os dados de exemplo) ── */

  const { and, eq, isNull } = await import("drizzle-orm")
  const { getDb } = await import("../src/db/client")
  const s = await import("../src/db/schema")
  const { processarLeadExterno } = await import("../src/server/entrada")
  const dom = await import("../src/server/dominio")
  const { verificarSla } = await import("../src/server/notificacoes")

  const db = await getDb()
  const imoveisDb = await db.select().from(s.imoveis)
  const imovel = (codigo: string) => imoveisDb.find((i) => i.codigo === codigo)!.id
  const [admin] = await db.select().from(s.usuarios).where(eq(s.usuarios.email, "socio@rd.local"))
  const autor = { id: admin!.id, nome: admin!.nome, papel: admin!.papel }
  const op = async (id: string) => (await db.select().from(s.oportunidades).where(eq(s.oportunidades.id, id)))[0]!
  const mover = async (id: string, para: Etapa, motivo?: string) => {
    const atual = await op(id) // lido antes: o PGlite tem uma conexão só, a transação a ocupa
    return db.transaction((tx) => dom.aplicarMudancaEtapa(tx, autor, atual, para, motivo))
  }
  const lp = { fonte: "landing_page" as const, origem: "landing_page" as const, payload: {} }
  const idDe = (r: Awaited<ReturnType<typeof processarLeadExterno>>) => {
    assert.equal(r.status, "processado", JSON.stringify(r))
    return (r as { oportunidadeId: string }).oportunidadeId
  }

  let opAna = ""
  await caso("landing page com o código do imóvel na mensagem", async () => {
    const r = await processarLeadExterno({
      ...lp,
      externoId: "lp-1",
      nome: "Ana Teste",
      telefone: "(65) 98123-4501",
      mensagem: "Tenho interesse na SUP-ITA-14",
      consentimento: { texto: "Aceito ser contatada.", origem: "LP" },
    })
    opAna = idDe(r)
    assert.ok(r.status === "processado" && r.novo && r.imovelIdentificado)
    const o = await op(opAna)
    assert.equal(o.etapa, "novo")
    assert.equal(o.imovelId, imovel("SUP-ITA-14"))
    assert.equal(o.imovelIdentificadoPor, "codigo")
    const [l] = await db.select().from(s.leads).where(eq(s.leads.id, o.leadId))
    assert.ok(l!.consentimentoEm, "consentimento registrado na origem")
  })
  await caso("o mesmo evento chegando de novo é ignorado (idempotência)", async () => {
    const r = await processarLeadExterno({ ...lp, externoId: "lp-1", nome: "Ana Teste", telefone: "(65) 98123-4501" })
    assert.equal(r.status, "duplicado")
  })
  await caso("telefone repetido em outro formato vira nova conversão, não lead novo", async () => {
    const r = await processarLeadExterno({ ...lp, externoId: "lp-2", nome: "Ana T.", telefone: "+55 65 98123-4501" })
    assert.equal(idDe(r), opAna)
    assert.ok(r.status === "processado" && !r.novo)
    assert.equal((await db.select().from(s.leads).where(eq(s.leads.telefone, "+5565981234501"))).length, 1)
    const hist = await db.select().from(s.interacoes).where(eq(s.interacoes.oportunidadeId, opAna))
    assert.ok(hist.some((h) => h.descricao.startsWith("Nova conversão")))
  })

  let opBruno = ""
  await caso("sem pista do imóvel → card com imóvel a definir", async () => {
    const r = await processarLeadExterno({ ...lp, externoId: "lp-3", nome: "Bruno Teste", telefone: "65981234502", mensagem: "Quais casas vocês têm?" })
    opBruno = idDe(r)
    assert.ok(r.status === "processado" && r.novo && !r.imovelIdentificado)
    assert.equal((await op(opBruno)).imovelId, null)
  })
  await caso("nova conversão com código preenche o card a definir", async () => {
    const r = await processarLeadExterno({ ...lp, externoId: "lp-4", nome: "Bruno Teste", telefone: "65981234502", codigoImovel: "alp-cba-07" })
    assert.equal(idDe(r), opBruno)
    assert.equal((await op(opBruno)).imovelId, imovel("ALP-CBA-07"))
  })
  await caso("telefone inválido fica registrado como erro", async () => {
    const r = await processarLeadExterno({ ...lp, externoId: "lp-5", nome: "Carla Teste", telefone: "123" })
    assert.equal(r.status, "erro")
    const [ev] = await db
      .select()
      .from(s.webhookEventos)
      .where(and(eq(s.webhookEventos.fonte, "landing_page"), eq(s.webhookEventos.externoId, "lp-5")))
    assert.equal(ev?.status, "erro")
  })

  let opDiego = ""
  await caso("mapeamento de campanha do Meta identifica o imóvel", async () => {
    await db.insert(s.integracaoMapeamentos).values({ fonte: "meta", tipo: "campanha", chave: "120200000000001", imovelId: imovel("FLO-CBA-03") })
    const r = await processarLeadExterno({
      fonte: "meta",
      origem: "meta_form",
      externoId: "L-100",
      nome: "Diego Teste",
      telefone: "65981234503",
      meta: { campanha: "120200000000001", anuncio: "999" },
      payload: {},
    })
    opDiego = idDe(r)
    const o = await op(opDiego)
    assert.equal(o.imovelId, imovel("FLO-CBA-03"))
    assert.equal(o.imovelIdentificadoPor, "mapeamento")
  })
  await caso("lead perdido que volta pelo mesmo imóvel é reativado em Novo lead", async () => {
    await mover(opAna, "perdido", "Sem retorno")
    const r = await processarLeadExterno({ ...lp, externoId: "lp-6", nome: "Ana Teste", telefone: "65981234501", codigoImovel: "SUP-ITA-14" })
    assert.equal(idDe(r), opAna)
    assert.ok(r.status === "processado" && r.novo, "reativado conta como novo (avisa a equipe)")
    const o = await op(opAna)
    assert.equal(o.etapa, "novo")
    assert.equal(o.primeiroContatoEm, null, "SLA volta a correr")
  })

  /* ─── Cadências, visitas e SLA ───────────────────────────────────── */

  const abertasDe = (id: string) =>
    db
      .select()
      .from(s.tarefas)
      .where(and(eq(s.tarefas.oportunidadeId, id), eq(s.tarefas.origem, "cadencia"), isNull(s.tarefas.concluidaEm)))

  await caso("cadência: primeiro contato gera D+1 e D+3 às 10h em dia útil", async () => {
    await mover(opBruno, "primeiro_contato")
    const t = await abertasDe(opBruno)
    assert.deepEqual(t.map((x) => x.titulo).sort(), ["Retomar contato e qualificar", "Segunda tentativa de contato"])
    for (const x of t) {
      const z = cuiaba(x.venceEm)
      assert.ok(z.getDay() >= 1 && z.getDay() <= 5, "dia útil")
      assert.equal(z.getHours(), 10)
      assert.ok(x.venceEm.getTime() > Date.now())
    }
    const o = await op(opBruno)
    assert.ok(o.primeiroContatoEm, "sair de Novo lead encerra o SLA")
    assert.equal(o.responsavelId, autor.id, "quem moveu assume o lead")
  })
  await caso("trocar de etapa troca as tarefas automáticas", async () => {
    await mover(opBruno, "qualificado")
    assert.deepEqual((await abertasDe(opBruno)).map((x) => x.titulo), ["Propor data de visita"])
  })
  await caso("visita gera a confirmação na véspera útil, às 10h", async () => {
    const o = await op(opDiego)
    const hoje = cuiaba(new Date())
    const segunda = new TZDate(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 3, 15, 0, 0, ex.TZ)
    while (segunda.getDay() !== 1) segunda.setDate(segunda.getDate() + 1)
    const [v] = await db
      .insert(s.visitas)
      .values({ oportunidadeId: o.id, imovelId: o.imovelId!, agendadaPara: new Date(segunda.getTime()), conduzidaPorId: autor.id })
      .returning()
    await db.transaction((tx) => dom.agendarConfirmacaoVisita(tx, v!, o, autor))
    const [t] = await db.select().from(s.tarefas).where(eq(s.tarefas.visitaId, v!.id))
    const z = cuiaba(t!.venceEm)
    assert.equal(z.getDay(), 5, "sexta-feira")
    assert.equal(z.getHours(), 10)
    assert.equal(ex.diaIso(t!.venceEm), ex.diaIso(new Date(segunda.getTime() - 3 * 86_400_000)))
  })
  await caso("lead perdido cancela visitas futuras, a confirmação e a cadência", async () => {
    await mover(opDiego, "perdido", "Comprou outro imóvel")
    const vs = await db.select().from(s.visitas).where(eq(s.visitas.oportunidadeId, opDiego))
    assert.ok(vs.length > 0 && vs.every((v) => v.status === "cancelada"))
    const pendentes = await db
      .select()
      .from(s.tarefas)
      .where(and(eq(s.tarefas.oportunidadeId, opDiego), isNull(s.tarefas.concluidaEm)))
    assert.equal(pendentes.length, 0)
  })
  await caso("SLA estourado avisa uma vez só", async () => {
    const r = await db.transaction((tx) =>
      dom.registrarEntradaLead(tx, { nome: "Eva Teste", telefone: "+5565981234504", origem: "whatsapp", imovelId: null, entrouEm: em("2026-10-20", "10:00") }, dom.SISTEMA),
    )
    await verificarSla(em("2026-10-20", "10:03"))
    assert.equal((await op(r.oportunidadeId)).slaAlertadoEm, null, "3 minutos: ainda não estourou")
    await verificarSla(em("2026-10-20", "10:06"))
    const alertado = (await op(r.oportunidadeId)).slaAlertadoEm
    assert.ok(alertado, "6 minutos: alerta enviado")
    await verificarSla(em("2026-10-20", "10:30"))
    assert.equal((await op(r.oportunidadeId)).slaAlertadoEm?.getTime(), alertado.getTime(), "não repete o alerta")
  })

  const total = passaram + falhas.length
  if (falhas.length) {
    console.error(`${falhas.length} de ${total} casos falharam:\n${falhas.join("\n")}`)
    process.exitCode = 1
  } else {
    console.log(`ok — ${total} casos da Fase 2`)
    process.exitCode = 0
  }
}

main()
  .catch((e) => {
    console.error("FALHOU:", e)
    process.exitCode = 1
  })
  .finally(() => rmSync(dir, { recursive: true, force: true }))
