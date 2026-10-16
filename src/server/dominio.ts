import "server-only"
import { and, asc, eq, gt, inArray, isNull } from "drizzle-orm"
import type { Tx } from "@/db/client"
import * as s from "@/db/schema"
import type { Etapa, FormaPagamento, Origem, Papel } from "@/db/schema"
import { FORMAS_PAGAMENTO, nomeEtapa, ORIGENS, PROPOSTA_EM_ABERTO, textoComparacao } from "@/lib/domain"
import { adicionarDiasUteis, diaUtilAnterior } from "@/lib/expediente"
import { reais } from "@/lib/format"
import { acharImovel, detectarImovelNoTexto, type ImovelChave } from "@/lib/identificacao"

/*
 * Regras de negócio compartilhadas pelas ações da tela, pelo webhook e pela importação.
 * Tudo aqui recebe uma transação: ou a operação inteira acontece, ou nada acontece.
 */

/** Quem executa a ação. `id: null` = o próprio sistema (webhook, agendador). */
export type Autor = { id: string | null; nome: string; papel?: Papel }
export const SISTEMA: Autor = { id: null, nome: "Sistema" }

/* ─── Cadências ─────────────────────────────────────────────────────── */

/** Remove as tarefas automáticas ainda abertas do card (ao trocar de etapa). */
export async function limparCadencia(tx: Tx, oportunidadeId: string) {
  await tx
    .delete(s.tarefas)
    .where(and(eq(s.tarefas.oportunidadeId, oportunidadeId), eq(s.tarefas.origem, "cadencia"), isNull(s.tarefas.concluidaEm)))
}

/** Cria as tarefas das regras de cadência da etapa, contando a partir de `base`. */
export async function gerarCadencia(tx: Tx, op: s.Oportunidade, etapa: Etapa, base: Date, autor: Autor) {
  const regras = await tx
    .select()
    .from(s.cadenciaRegras)
    .where(and(eq(s.cadenciaRegras.etapa, etapa), eq(s.cadenciaRegras.ativo, true)))
    .orderBy(asc(s.cadenciaRegras.diasUteis), asc(s.cadenciaRegras.ordem))
  const novas = []
  for (const r of regras) {
    const responsavelId =
      r.para === "corretor"
        ? (op.corretorId ?? op.responsavelId ?? autor.id)
        : (op.responsavelId ?? (autor.papel !== "corretor" ? autor.id : null) ?? op.corretorId)
    if (!responsavelId) continue
    novas.push({
      oportunidadeId: op.id,
      titulo: r.titulo,
      venceEm: adicionarDiasUteis(base, r.diasUteis, r.hora),
      responsavelId,
      origem: "cadencia",
      regraId: r.id,
    })
  }
  if (novas.length) await tx.insert(s.tarefas).values(novas)
  return novas.length
}

/* ─── Etapas ────────────────────────────────────────────────────────── */

/**
 * Move o card de etapa: grava histórico e linha do tempo, troca as tarefas automáticas
 * pelas da nova etapa e aplica as regras de saída de "Novo lead" (SLA e dono).
 */
export async function aplicarMudancaEtapa(tx: Tx, autor: Autor, op: s.Oportunidade, para: Etapa, motivoPerda?: string) {
  const agora = new Date()
  const patch: Partial<s.Oportunidade> = { etapa: para, etapaDesde: agora, motivoPerda: para === "perdido" ? motivoPerda : null }
  // Sair de "Novo lead" significa que alguém falou com o lead: para o SLA e assume.
  if (op.etapa === "novo" && para !== "novo") {
    if (!op.primeiroContatoEm) patch.primeiroContatoEm = agora
    if (!op.responsavelId && autor.id && autor.papel !== "corretor") patch.responsavelId = autor.id
  }
  const [atualizada] = await tx.update(s.oportunidades).set(patch).where(eq(s.oportunidades.id, op.id)).returning()
  await tx.insert(s.etapasHistorico).values({ oportunidadeId: op.id, de: op.etapa, para, porId: autor.id, em: agora })
  await tx.insert(s.interacoes).values({
    leadId: op.leadId,
    oportunidadeId: op.id,
    tipo: "etapa",
    descricao: para === "perdido" ? `Marcado como perdido — ${motivoPerda}.` : `Moveu de ${nomeEtapa(op.etapa)} para ${nomeEtapa(para)}.`,
    metadados: { de: op.etapa, para },
    autorId: autor.id,
    em: agora,
  })

  await limparCadencia(tx, op.id)
  if (para === "ganho" || para === "perdido") {
    // Fora do funil: visitas futuras são canceladas e suas tarefas somem.
    const futuras = await tx
      .update(s.visitas)
      .set({ status: "cancelada" })
      .where(and(eq(s.visitas.oportunidadeId, op.id), eq(s.visitas.status, "agendada"), gt(s.visitas.agendadaPara, agora)))
      .returning({ id: s.visitas.id })
    if (futuras.length) {
      await tx.delete(s.tarefas).where(and(inArray(s.tarefas.visitaId, futuras.map((v) => v.id)), isNull(s.tarefas.concluidaEm)))
    }
  } else {
    await gerarCadencia(tx, atualizada!, para, agora, autor)
  }
  return atualizada!
}

/* ─── Visitas ───────────────────────────────────────────────────────── */

/** Cria (ou recria) a tarefa "Confirmar visita na véspera" ligada à visita. */
export async function agendarConfirmacaoVisita(tx: Tx, visita: s.Visita, op: s.Oportunidade, autor: Autor) {
  await tx.delete(s.tarefas).where(and(eq(s.tarefas.visitaId, visita.id), isNull(s.tarefas.concluidaEm)))
  const agora = Date.now()
  const inicio = visita.agendadaPara.getTime()
  if (inicio - agora < 2 * 60 * 60_000) return // a menos de 2h: não há o que confirmar
  let vence = diaUtilAnterior(visita.agendadaPara, 10)
  if (vence.getTime() <= agora) vence = new Date(Math.min(agora + 30 * 60_000, inicio - 60 * 60_000))
  const responsavelId = op.responsavelId ?? autor.id ?? op.corretorId
  if (!responsavelId) return
  await tx.insert(s.tarefas).values({
    oportunidadeId: op.id,
    titulo: "Confirmar a visita com o cliente",
    venceEm: vence,
    responsavelId,
    origem: "visita",
    visitaId: visita.id,
  })
}

/* ─── Identificação do imóvel ───────────────────────────────────────── */

export type PistasImovel = {
  codigo?: string | null // código ou título informado explicitamente
  textos?: (string | null | undefined)[] // mensagem, nome do formulário, campanha, anúncio, URL
  meta?: { anuncio?: string | null; conjunto?: string | null; campanha?: string | null; formulario?: string | null }
}
export type ImovelIdentificado = { imovelId: string | null; por: "codigo" | "mapeamento" | "texto" | null; detalhe?: string }

export async function carregarImoveisChave(tx: Tx): Promise<ImovelChave[]> {
  return tx
    .select({ id: s.imoveis.id, codigo: s.imoveis.codigo, titulo: s.imoveis.titulo, condominio: s.imoveis.condominio, status: s.imoveis.status })
    .from(s.imoveis)
}

export async function identificarImovel(tx: Tx, pistas: PistasImovel): Promise<ImovelIdentificado> {
  const imoveis = await carregarImoveisChave(tx)

  const explicito = acharImovel(pistas.codigo, imoveis)
  if (explicito) return { imovelId: explicito.id, por: "codigo", detalhe: explicito.codigo }

  // Mapeamento de IDs do Meta: o vínculo mais específico vence (anúncio › conjunto › campanha › formulário).
  const ordem: [string, string | null | undefined][] = [
    ["anuncio", pistas.meta?.anuncio],
    ["conjunto", pistas.meta?.conjunto],
    ["campanha", pistas.meta?.campanha],
    ["formulario", pistas.meta?.formulario],
  ]
  for (const [tipo, chave] of ordem) {
    if (!chave) continue
    const [m] = await tx
      .select({ imovelId: s.integracaoMapeamentos.imovelId, rotulo: s.integracaoMapeamentos.rotulo })
      .from(s.integracaoMapeamentos)
      .where(and(eq(s.integracaoMapeamentos.fonte, "meta"), eq(s.integracaoMapeamentos.tipo, tipo), eq(s.integracaoMapeamentos.chave, chave)))
    if (m) return { imovelId: m.imovelId, por: "mapeamento", detalhe: m.rotulo ?? `${tipo} ${chave}` }
  }

  const noTexto = detectarImovelNoTexto(pistas.textos ?? [], imoveis)
  if (noTexto) return { imovelId: noTexto.imovel.id, por: noTexto.por, detalhe: noTexto.trecho }

  return { imovelId: null, por: null }
}

/* ─── Entrada de lead (manual, webhook, importação) ─────────────────── */

export type EntradaLead = {
  nome: string
  telefone: string // E.164 já normalizado
  email?: string | null
  origem: Origem
  origemDetalhe?: s.Oportunidade["origemDetalhe"]
  imovelId: string | null
  imovelIdentificadoPor?: string | null
  observacao?: string | null
  consentimento?: { em: Date; texto: string | null; origem: string } | null
  entrouEm?: Date
  /** Etapa de entrada. Fora de "novo", o card já nasce com o primeiro contato feito (sem SLA). */
  etapaInicial?: Extract<Etapa, "novo" | "primeiro_contato" | "nutricao">
  responsavelId?: string | null
  /** Telefone que já existe: registrar nova conversão (padrão) ou ignorar. */
  duplicados?: "nova_conversao" | "ignorar"
  gerarTarefas?: boolean
  /** Importações não disparam alerta de SLA. */
  semAlertaSla?: boolean
}

export type ResultadoEntrada = {
  status: "novo" | "nova_conversao" | "ignorado"
  oportunidadeId: string
  leadId: string
  reativado: boolean
}

export async function registrarEntradaLead(tx: Tx, d: EntradaLead, autor: Autor): Promise<ResultadoEntrada> {
  const agora = new Date()
  const entrouEm = d.entrouEm ?? agora
  const etapa = d.etapaInicial ?? "novo"
  const canal = ORIGENS[d.origem]

  const [existente] = await tx.select().from(s.leads).where(and(eq(s.leads.telefone, d.telefone), isNull(s.leads.anonimizadoEm)))

  if (existente) {
    const ops = await tx.select().from(s.oportunidades).where(eq(s.oportunidades.leadId, existente.id))
    if (d.duplicados === "ignorar") {
      return { status: "ignorado", oportunidadeId: ops[0]?.id ?? "", leadId: existente.id, reativado: false }
    }
    if (!existente.email && d.email) await tx.update(s.leads).set({ email: d.email }).where(eq(s.leads.id, existente.id))

    // Mesmo imóvel → mesmo card. Card sem imóvel recebe o imóvel que acabou de ser identificado.
    const alvo =
      (d.imovelId ? ops.find((o) => o.imovelId === d.imovelId) : ops.find((o) => o.imovelId === null)) ??
      (d.imovelId ? ops.find((o) => o.imovelId === null) : undefined) ??
      (!d.imovelId ? ops.find((o) => !["ganho", "perdido"].includes(o.etapa)) : undefined)

    if (alvo) {
      if (!alvo.imovelId && d.imovelId) {
        await tx
          .update(s.oportunidades)
          .set({ imovelId: d.imovelId, imovelIdentificadoPor: d.imovelIdentificadoPor ?? null })
          .where(eq(s.oportunidades.id, alvo.id))
      }
      await tx.insert(s.interacoes).values({
        leadId: existente.id,
        oportunidadeId: alvo.id,
        tipo: "sistema",
        descricao: `Nova conversão (${canal}) — o lead voltou a demonstrar interesse.${d.observacao ? ` ${d.observacao}` : ""}`,
        metadados: d.origemDetalhe ?? undefined,
        autorId: autor.id,
      })
      let reativado = false
      if (alvo.etapa === "perdido" || alvo.etapa === "nutricao") {
        await aplicarMudancaEtapa(tx, autor, alvo, "novo")
        await tx
          .update(s.oportunidades)
          .set({ entrouEm: agora, primeiroContatoEm: null, slaAlertadoEm: null })
          .where(eq(s.oportunidades.id, alvo.id))
        reativado = true
      }
      return { status: "nova_conversao", oportunidadeId: alvo.id, leadId: existente.id, reativado }
    }
  }

  const lead =
    existente ??
    (
      await tx
        .insert(s.leads)
        .values({
          nome: d.nome,
          telefone: d.telefone,
          email: d.email || null,
          consentimentoEm: d.consentimento?.em ?? null,
          consentimentoTexto: d.consentimento?.texto ?? null,
          consentimentoOrigem: d.consentimento?.origem ?? null,
          criadoEm: entrouEm,
        })
        .returning()
    )[0]!

  const [op] = await tx
    .insert(s.oportunidades)
    .values({
      leadId: lead.id,
      imovelId: d.imovelId,
      imovelIdentificadoPor: d.imovelId ? (d.imovelIdentificadoPor ?? null) : null,
      etapa,
      etapaDesde: agora,
      origem: d.origem,
      origemDetalhe: d.origemDetalhe ?? {},
      responsavelId: d.responsavelId ?? null,
      entrouEm,
      primeiroContatoEm: etapa === "novo" ? null : entrouEm,
      slaAlertadoEm: d.semAlertaSla ? agora : null,
    })
    .returning()
  await tx.insert(s.etapasHistorico).values({ oportunidadeId: op!.id, para: etapa, porId: autor.id, em: agora })
  await tx.insert(s.interacoes).values({
    leadId: lead.id,
    oportunidadeId: op!.id,
    tipo: "sistema",
    descricao: `Entrou por ${canal}${d.origemDetalhe?.campanha ? ` — campanha “${d.origemDetalhe.campanha}”` : ""}${autor.id ? ` (cadastro de ${autor.nome})` : ""}.${d.observacao ? ` ${d.observacao}` : ""}`,
    metadados: d.origemDetalhe ?? undefined,
    autorId: autor.id,
    em: entrouEm,
  })
  if (etapa !== "novo" && d.gerarTarefas !== false) await gerarCadencia(tx, op!, etapa, agora, autor)
  return { status: "novo", oportunidadeId: op!.id, leadId: lead.id, reativado: false }
}

/* ─── Propostas ─────────────────────────────────────────────────────── */

export type NovaProposta = {
  valor: number
  formaPagamento?: FormaPagamento | null
  entrada?: number | null
  valorPermuta?: number | null
  permutaDescricao?: string | null
  condicoes?: string | null
  validaAte?: string | null // yyyy-mm-dd
}

/** Etapas em que registrar uma proposta leva o card para "Proposta". */
const ANTES_DA_PROPOSTA: Etapa[] = ["novo", "primeiro_contato", "qualificado", "visita_agendada", "visita_realizada", "nutricao"]

const diaMes = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

/**
 * Registra a proposta do cliente. Só existe uma proposta em jogo por card: a anterior,
 * se ainda aberta, vira "substituída". O card vai para "Proposta" se ainda não passou dela.
 * O chamador garante que o card tem imóvel e não está ganho nem perdido.
 */
export async function registrarProposta(tx: Tx, autor: Autor, op: s.Oportunidade, d: NovaProposta) {
  const [imovel] = await tx.select({ valor: s.imoveis.valorAnunciado }).from(s.imoveis).where(eq(s.imoveis.id, op.imovelId!))
  const agora = new Date()
  await tx
    .update(s.propostas)
    .set({ status: "substituida", atualizadoEm: agora })
    .where(and(eq(s.propostas.oportunidadeId, op.id), inArray(s.propostas.status, PROPOSTA_EM_ABERTO)))
  const [proposta] = await tx
    .insert(s.propostas)
    .values({
      oportunidadeId: op.id,
      imovelId: op.imovelId!,
      valor: d.valor,
      valorAnunciado: imovel!.valor,
      formaPagamento: d.formaPagamento ?? null,
      entrada: d.entrada ?? null,
      valorPermuta: d.valorPermuta ?? null,
      permutaDescricao: d.permutaDescricao ?? null,
      condicoes: d.condicoes ?? null,
      validaAte: d.validaAte ?? null,
      criadoPorId: autor.id,
      criadoEm: agora,
      atualizadoEm: agora,
    })
    .returning()
  const forma = d.formaPagamento && d.formaPagamento !== "a_definir" ? `, ${FORMAS_PAGAMENTO[d.formaPagamento].toLowerCase()}` : ""
  await tx.insert(s.interacoes).values({
    leadId: op.leadId,
    oportunidadeId: op.id,
    tipo: "proposta",
    descricao: `Proposta de ${reais(d.valor)} (${textoComparacao(d.valor, imovel!.valor)})${forma}.${d.validaAte ? ` Válida até ${diaMes(d.validaAte)}.` : ""}`,
    metadados: { propostaId: proposta!.id },
    autorId: autor.id,
    em: agora,
  })
  if (ANTES_DA_PROPOSTA.includes(op.etapa)) await aplicarMudancaEtapa(tx, autor, op, "proposta")
  return proposta!
}

export type RespostaProposta =
  | { acao: "contraproposta"; valor: number }
  | { acao: "aceita"; valor?: number }
  | { acao: "recusada"; motivo?: string }
  | { acao: "cancelada" }

/**
 * Resposta a uma proposta em jogo. Contraproposta leva o card para "Negociação";
 * aceita fecha o negócio (card em "Ganho") com o valor aceito; recusada e cancelada
 * não mexem na etapa: a equipe decide entre nova proposta, nutrição ou perda.
 */
export async function responderProposta(tx: Tx, autor: Autor, proposta: s.Proposta, op: s.Oportunidade, r: RespostaProposta) {
  const agora = new Date()
  const base = { status: r.acao, respondidaEm: agora, atualizadoEm: agora }
  let descricao: string
  if (r.acao === "contraproposta") {
    await tx.update(s.propostas).set({ ...base, valorContraproposta: r.valor }).where(eq(s.propostas.id, proposta.id))
    descricao = `Contraproposta do proprietário: ${reais(r.valor)} (${textoComparacao(r.valor, proposta.valorAnunciado)}).`
  } else if (r.acao === "aceita") {
    const fechado = r.valor ?? proposta.valorContraproposta ?? proposta.valor
    await tx.update(s.propostas).set({ ...base, valorFechado: fechado }).where(eq(s.propostas.id, proposta.id))
    descricao = `Proposta aceita: negócio fechado em ${reais(fechado)} (${textoComparacao(fechado, proposta.valorAnunciado)}).`
  } else if (r.acao === "recusada") {
    await tx
      .update(s.propostas)
      .set({ ...base, motivoRecusa: r.motivo || null })
      .where(eq(s.propostas.id, proposta.id))
    descricao = `Proposta de ${reais(proposta.valor)} recusada${r.motivo ? `: ${r.motivo}` : ""}.`
  } else {
    await tx.update(s.propostas).set(base).where(eq(s.propostas.id, proposta.id))
    descricao = `Proposta de ${reais(proposta.valor)} cancelada pelo cliente.`
  }
  await tx.insert(s.interacoes).values({
    leadId: op.leadId,
    oportunidadeId: op.id,
    tipo: "proposta",
    descricao,
    metadados: { propostaId: proposta.id, acao: r.acao },
    autorId: autor.id,
    em: agora,
  })
  if (r.acao === "contraproposta" && op.etapa === "proposta") await aplicarMudancaEtapa(tx, autor, op, "negociacao")
  if (r.acao === "aceita" && op.etapa !== "ganho") await aplicarMudancaEtapa(tx, autor, op, "ganho")
}

