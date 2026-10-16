import "server-only"
import { TZDate } from "@date-fns/tz"
import { and, asc, desc, eq, gte, ilike, inArray, isNotNull, isNull, lt, ne, or, sql, type SQL } from "drizzle-orm"
import { notFound } from "next/navigation"
import { getDb } from "@/db/client"
import * as s from "@/db/schema"
import type { CanalMensagem } from "@/db/schema"
import { pode, type UsuarioAtual } from "@/lib/auth"
import { hojeIso, intervalo } from "@/lib/agenda"
import { alcancePorEtapa, intervaloPeriodo, mediana, type Periodo } from "@/lib/dashboard"
import { ETAPAS, ETAPAS_FUNIL, ORIGENS, PROPOSTA_EM_ABERTO } from "@/lib/domain"
import { msDeExpediente, SLA_MINUTOS, TZ } from "@/lib/expediente"

/*
 * Camada de acesso a dados (DAL). Toda leitura passa por aqui e recebe o
 * usuário atual, para aplicar as regras de visibilidade por papel.
 * No Supabase, as mesmas regras também ficam nas policies de RLS.
 */

function escopoOportunidades(u: UsuarioAtual): SQL | undefined {
  return pode.verTodosLeads(u) ? undefined : eq(s.oportunidades.corretorId, u.id)
}

function limitesDoDia(base = new Date()) {
  const z = new TZDate(base, TZ)
  const inicio = new TZDate(z.getFullYear(), z.getMonth(), z.getDate(), 0, 0, 0, TZ)
  const fim = new TZDate(z.getFullYear(), z.getMonth(), z.getDate() + 1, 0, 0, 0, TZ)
  return { inicio: new Date(inicio.getTime()), fim: new Date(fim.getTime()) }
}

const capaSub = sql<string | null>`(select f.url from imovel_fotos f where f.imovel_id = "imoveis"."id" order by f.capa desc, f.ordem asc limit 1)`

/** Visita marcada que já passou e ainda não teve o pós-visita registrado. */
const POS_VISITA_ATRASO = sql`now() - interval '30 minutes'`

/** Em left joins, o Drizzle devolve o objeto com campos nulos; aqui vira null de verdade. */
const objetoOuNull = <T extends { id: string | null }>(o: T | null) => (o?.id ? (o as T & { id: string }) : null)

/* ─── Kanban ─────────────────────────────────────────────────────────── */

export type CardFunil = Awaited<ReturnType<typeof getFunil>>[number]

export async function getFunil(u: UsuarioAtual) {
  const db = await getDb()
  const agora = new Date()
  const trintaDias = new Date(agora.getTime() - 30 * 86_400_000)
  const rows = await db
    .select({
      id: s.oportunidades.id,
      etapa: s.oportunidades.etapa,
      etapaDesde: s.oportunidades.etapaDesde,
      temperatura: s.oportunidades.temperatura,
      entrouEm: s.oportunidades.entrouEm,
      primeiroContatoEm: s.oportunidades.primeiroContatoEm,
      origem: s.oportunidades.origem,
      motivoPerda: s.oportunidades.motivoPerda,
      lead: { id: s.leads.id, nome: s.leads.nome, telefone: s.leads.telefone },
      imovel: {
        id: s.imoveis.id,
        titulo: s.imoveis.titulo,
        codigo: s.imoveis.codigo,
        condominio: s.imoveis.condominio,
        valor: s.imoveis.valorAnunciado,
        capa: capaSub,
      },
      responsavel: { id: s.usuarios.id, nome: s.usuarios.nome },
      proximaVisita: sql<Date | null>`(select min(v.agendada_para) from visitas v where v.oportunidade_id = "oportunidades"."id" and v.status = 'agendada' and v.agendada_para >= now() - interval '2 hours')`.mapWith(
        (v) => (v ? new Date(v) : null),
      ),
      posVisitaPendente: sql<boolean>`exists(select 1 from visitas v where v.oportunidade_id = "oportunidades"."id" and v.status = 'agendada' and v.agendada_para < ${POS_VISITA_ATRASO})`,
      tarefaAtrasada: sql<boolean>`exists(select 1 from tarefas t where t.oportunidade_id = "oportunidades"."id" and t.concluida_em is null and t.vence_em < now())`,
    })
    .from(s.oportunidades)
    .innerJoin(s.leads, eq(s.leads.id, s.oportunidades.leadId))
    .leftJoin(s.imoveis, eq(s.imoveis.id, s.oportunidades.imovelId))
    .leftJoin(s.usuarios, eq(s.usuarios.id, s.oportunidades.responsavelId))
    .where(
      and(
        escopoOportunidades(u),
        isNull(s.leads.anonimizadoEm),
        or(sql`${s.oportunidades.etapa} not in ('ganho','perdido')`, gte(s.oportunidades.etapaDesde, trintaDias)),
      ),
    )
    .orderBy(asc(s.oportunidades.entrouEm))
  return rows.map((r) => ({ ...r, responsavel: objetoOuNull(r.responsavel), imovel: objetoOuNull(r.imovel) }))
}

/* ─── Detalhe da oportunidade ───────────────────────────────────────── */

export async function getOportunidade(u: UsuarioAtual, id: string) {
  const db = await getDb()
  const op = await db.query.oportunidades.findFirst({
    where: and(eq(s.oportunidades.id, id), escopoOportunidades(u)),
    with: {
      lead: true,
      imovel: { with: { fotos: { orderBy: [desc(s.imovelFotos.capa), asc(s.imovelFotos.ordem)] } } },
      responsavel: { columns: { id: true, nome: true, telefone: true } },
      corretor: { columns: { id: true, nome: true } },
      visitas: {
        orderBy: [desc(s.visitas.agendadaPara)],
        with: { conduzidaPor: { columns: { id: true, nome: true } } },
      },
      tarefas: {
        where: isNull(s.tarefas.concluidaEm),
        orderBy: [asc(s.tarefas.venceEm)],
        with: { responsavel: { columns: { id: true, nome: true } } },
      },
      propostas: {
        orderBy: [desc(s.propostas.criadoEm)],
        with: { criadoPor: { columns: { nome: true } } },
      },
    },
  })
  if (!op || op.lead.anonimizadoEm) notFound()

  const [timeline, outras, documentos] = await Promise.all([
    db.query.interacoes.findMany({
      where: eq(s.interacoes.leadId, op.leadId),
      orderBy: [desc(s.interacoes.em)],
      with: {
        autor: { columns: { id: true, nome: true } },
        oportunidade: { columns: { id: true }, with: { imovel: { columns: { titulo: true } } } },
      },
    }),
    db
      .select({
        id: s.oportunidades.id,
        etapa: s.oportunidades.etapa,
        imovelId: s.oportunidades.imovelId,
        imovel: s.imoveis.titulo,
        valor: s.imoveis.valorAnunciado,
        capa: capaSub,
      })
      .from(s.oportunidades)
      .leftJoin(s.imoveis, eq(s.imoveis.id, s.oportunidades.imovelId))
      .where(and(eq(s.oportunidades.leadId, op.leadId), ne(s.oportunidades.id, op.id), escopoOportunidades(u))),
    getDocumentos({ leadId: op.leadId }),
  ])

  return { ...op, timeline, outrasOportunidades: outras, documentos }
}

export type OportunidadeDetalhe = Awaited<ReturnType<typeof getOportunidade>>

/* ─── Hoje: tarefas, novos leads, visitas e pós-visitas pendentes ───── */

export async function getHoje(u: UsuarioAtual) {
  const db = await getDb()
  const { inicio, fim } = limitesDoDia()
  const semana = new Date(fim.getTime() + 6 * 86_400_000)

  const tarefaCols = {
    id: s.tarefas.id,
    titulo: s.tarefas.titulo,
    venceEm: s.tarefas.venceEm,
    concluidaEm: s.tarefas.concluidaEm,
    origem: s.tarefas.origem,
    oportunidade: {
      id: s.oportunidades.id,
      etapa: s.oportunidades.etapa,
      temperatura: s.oportunidades.temperatura,
    },
    lead: { nome: s.leads.nome, telefone: s.leads.telefone },
    imovel: { titulo: s.imoveis.titulo, capa: capaSub },
  }

  const base = () =>
    db
      .select(tarefaCols)
      .from(s.tarefas)
      .leftJoin(s.oportunidades, eq(s.oportunidades.id, s.tarefas.oportunidadeId))
      .leftJoin(s.leads, eq(s.leads.id, s.oportunidades.leadId))
      .leftJoin(s.imoveis, eq(s.imoveis.id, s.oportunidades.imovelId))

  const escopoVisitas = pode.verTodosLeads(u) ? undefined : or(eq(s.visitas.conduzidaPorId, u.id), eq(s.oportunidades.corretorId, u.id))
  const visitaCols = {
    id: s.visitas.id,
    agendadaPara: s.visitas.agendadaPara,
    oportunidadeId: s.visitas.oportunidadeId,
    lead: { nome: s.leads.nome, telefone: s.leads.telefone },
    imovel: { titulo: s.imoveis.titulo, capa: capaSub },
    conduzidaPor: s.usuarios.nome,
  }
  const visitasBase = () =>
    db
      .select(visitaCols)
      .from(s.visitas)
      .innerJoin(s.oportunidades, eq(s.oportunidades.id, s.visitas.oportunidadeId))
      .innerJoin(s.leads, eq(s.leads.id, s.oportunidades.leadId))
      .innerJoin(s.imoveis, eq(s.imoveis.id, s.visitas.imovelId))
      .leftJoin(s.usuarios, eq(s.usuarios.id, s.visitas.conduzidaPorId))

  const [pendentes, concluidasHoje, novos, visitasHoje, posVisita] = await Promise.all([
    base()
      .where(and(eq(s.tarefas.responsavelId, u.id), isNull(s.tarefas.concluidaEm), lt(s.tarefas.venceEm, semana)))
      .orderBy(asc(s.tarefas.venceEm)),
    base()
      .where(and(eq(s.tarefas.responsavelId, u.id), gte(s.tarefas.concluidaEm, inicio)))
      .orderBy(desc(s.tarefas.concluidaEm)),
    pode.verTodosLeads(u)
      ? db
          .select({
            id: s.oportunidades.id,
            entrouEm: s.oportunidades.entrouEm,
            origem: s.oportunidades.origem,
            responsavelId: s.oportunidades.responsavelId,
            lead: { nome: s.leads.nome, telefone: s.leads.telefone },
            imovel: { id: s.imoveis.id, titulo: s.imoveis.titulo, valor: s.imoveis.valorAnunciado, capa: capaSub },
          })
          .from(s.oportunidades)
          .innerJoin(s.leads, eq(s.leads.id, s.oportunidades.leadId))
          .leftJoin(s.imoveis, eq(s.imoveis.id, s.oportunidades.imovelId))
          .where(and(eq(s.oportunidades.etapa, "novo"), isNull(s.oportunidades.primeiroContatoEm), isNull(s.leads.anonimizadoEm)))
          .orderBy(asc(s.oportunidades.entrouEm))
          .then((rows) => rows.map((r) => ({ ...r, imovel: objetoOuNull(r.imovel) })))
      : Promise.resolve([]),
    visitasBase()
      .where(and(eq(s.visitas.status, "agendada"), gte(s.visitas.agendadaPara, inicio), lt(s.visitas.agendadaPara, fim), escopoVisitas))
      .orderBy(asc(s.visitas.agendadaPara)),
    visitasBase()
      .where(
        and(
          eq(s.visitas.status, "agendada"),
          lt(s.visitas.agendadaPara, POS_VISITA_ATRASO),
          gte(s.visitas.agendadaPara, new Date(Date.now() - 30 * 86_400_000)),
          escopoVisitas,
        ),
      )
      .orderBy(asc(s.visitas.agendadaPara)),
  ])

  const agora = new Date()
  return {
    atrasadas: pendentes.filter((t) => t.venceEm < agora),
    hoje: pendentes.filter((t) => t.venceEm >= agora && t.venceEm < fim),
    proximas: pendentes.filter((t) => t.venceEm >= fim),
    concluidasHoje,
    novos,
    visitasHoje: visitasHoje.filter((v) => !posVisita.some((p) => p.id === v.id)),
    posVisita,
  }
}

export type TarefaItem = Awaited<ReturnType<typeof getHoje>>["hoje"][number]
export type VisitaResumo = Awaited<ReturnType<typeof getHoje>>["posVisita"][number]

/* ─── Agenda ────────────────────────────────────────────────────────── */

export async function getAgenda(u: UsuarioAtual, inicio: Date, fim: Date, quem: "todos" | "meus") {
  const db = await getDb()
  const escopo = pode.verTodosLeads(u) ? undefined : or(eq(s.visitas.conduzidaPorId, u.id), eq(s.oportunidades.corretorId, u.id))
  const meus = quem === "meus" ? or(eq(s.visitas.conduzidaPorId, u.id), eq(s.oportunidades.responsavelId, u.id)) : undefined
  const rows = await db
    .select({
      id: s.visitas.id,
      agendadaPara: s.visitas.agendadaPara,
      duracaoMin: s.visitas.duracaoMin,
      status: s.visitas.status,
      observacoes: s.visitas.observacoes,
      temperatura: s.visitas.temperatura,
      proximoPasso: s.visitas.proximoPasso,
      feedback: s.visitas.feedback,
      oportunidadeId: s.visitas.oportunidadeId,
      etapa: s.oportunidades.etapa,
      lead: { nome: s.leads.nome, telefone: s.leads.telefone },
      imovel: {
        id: s.imoveis.id,
        titulo: s.imoveis.titulo,
        codigo: s.imoveis.codigo,
        condominio: s.imoveis.condominio,
        bairro: s.imoveis.bairro,
        valorAnunciado: s.imoveis.valorAnunciado,
        tourVirtualUrl: s.imoveis.tourVirtualUrl,
        videoUrl: s.imoveis.videoUrl,
        capa: capaSub,
      },
      conduzidaPor: { id: s.usuarios.id, nome: s.usuarios.nome },
    })
    .from(s.visitas)
    .innerJoin(s.oportunidades, eq(s.oportunidades.id, s.visitas.oportunidadeId))
    .innerJoin(s.leads, eq(s.leads.id, s.oportunidades.leadId))
    .innerJoin(s.imoveis, eq(s.imoveis.id, s.visitas.imovelId))
    .leftJoin(s.usuarios, eq(s.usuarios.id, s.visitas.conduzidaPorId))
    .where(and(gte(s.visitas.agendadaPara, inicio), lt(s.visitas.agendadaPara, fim), isNull(s.leads.anonimizadoEm), escopo, meus))
    .orderBy(asc(s.visitas.agendadaPara))
  return rows.map((r) => ({ ...r, conduzidaPor: objetoOuNull(r.conduzidaPor) }))
}

export type VisitaAgenda = Awaited<ReturnType<typeof getAgenda>>[number]

/** Cards ativos com imóvel definido, para escolher ao agendar uma visita pela agenda. */
export async function getOportunidadesParaAgendar(u: UsuarioAtual) {
  const db = await getDb()
  return db
    .select({
      id: s.oportunidades.id,
      etapa: s.oportunidades.etapa,
      corretorId: s.oportunidades.corretorId,
      lead: s.leads.nome,
      imovel: s.imoveis.titulo,
    })
    .from(s.oportunidades)
    .innerJoin(s.leads, eq(s.leads.id, s.oportunidades.leadId))
    .innerJoin(s.imoveis, eq(s.imoveis.id, s.oportunidades.imovelId))
    .where(and(escopoOportunidades(u), isNull(s.leads.anonimizadoEm), sql`${s.oportunidades.etapa} not in ('ganho','perdido')`))
    .orderBy(asc(s.leads.nome))
}

/* ─── Leads (lista e exportação) ────────────────────────────────────── */

export async function getListaLeads(u: UsuarioAtual, busca?: string) {
  const db = await getDb()
  const termo = busca?.trim()
  const digitos = termo?.replace(/\D/g, "")
  const rows = await db
    .select({
      id: s.oportunidades.id,
      etapa: s.oportunidades.etapa,
      temperatura: s.oportunidades.temperatura,
      entrouEm: s.oportunidades.entrouEm,
      origem: s.oportunidades.origem,
      lead: { nome: s.leads.nome, telefone: s.leads.telefone },
      imovel: { id: s.imoveis.id, titulo: s.imoveis.titulo, valor: s.imoveis.valorAnunciado, capa: capaSub },
      responsavel: s.usuarios.nome,
    })
    .from(s.oportunidades)
    .innerJoin(s.leads, eq(s.leads.id, s.oportunidades.leadId))
    .leftJoin(s.imoveis, eq(s.imoveis.id, s.oportunidades.imovelId))
    .leftJoin(s.usuarios, eq(s.usuarios.id, s.oportunidades.responsavelId))
    .where(
      and(
        escopoOportunidades(u),
        isNull(s.leads.anonimizadoEm),
        termo
          ? or(
              ilike(s.leads.nome, `%${termo}%`),
              ilike(s.leads.email, `%${termo}%`),
              ilike(s.imoveis.titulo, `%${termo}%`),
              digitos && digitos.length >= 4 ? ilike(s.leads.telefone, `%${digitos}%`) : undefined,
            )
          : undefined,
      ),
    )
    .orderBy(desc(s.oportunidades.entrouEm))
  return rows.map((r) => ({ ...r, imovel: objetoOuNull(r.imovel) }))
}

/** Linhas completas para exportar em planilha (só sócios exportam). */
export async function getExportacaoLeads(u: UsuarioAtual, etapa?: string) {
  const db = await getDb()
  const corretor = sql<string | null>`(select nome from usuarios c where c.id = "oportunidades"."corretor_id")`
  return db
    .select({
      nome: s.leads.nome,
      telefone: s.leads.telefone,
      email: s.leads.email,
      imovel: s.imoveis.titulo,
      codigo: s.imoveis.codigo,
      etapa: s.oportunidades.etapa,
      temperatura: s.oportunidades.temperatura,
      origem: s.oportunidades.origem,
      origemDetalhe: s.oportunidades.origemDetalhe,
      responsavel: s.usuarios.nome,
      corretor,
      entrouEm: s.oportunidades.entrouEm,
      primeiroContatoEm: s.oportunidades.primeiroContatoEm,
      motivoPerda: s.oportunidades.motivoPerda,
      capacidadeCompra: s.leads.capacidadeCompra,
      formaPagamento: s.leads.formaPagamento,
      prazoCompra: s.leads.prazoCompra,
      consentimentoEm: s.leads.consentimentoEm,
    })
    .from(s.oportunidades)
    .innerJoin(s.leads, eq(s.leads.id, s.oportunidades.leadId))
    .leftJoin(s.imoveis, eq(s.imoveis.id, s.oportunidades.imovelId))
    .leftJoin(s.usuarios, eq(s.usuarios.id, s.oportunidades.responsavelId))
    .where(
      and(
        escopoOportunidades(u),
        isNull(s.leads.anonimizadoEm),
        etapa && ETAPAS.some((e) => e.id === etapa) ? eq(s.oportunidades.etapa, etapa as s.Etapa) : undefined,
      ),
    )
    .orderBy(desc(s.oportunidades.entrouEm))
}

/* ─── Imóveis ───────────────────────────────────────────────────────── */

export async function getImoveis() {
  const db = await getDb()
  return db
    .select({
      id: s.imoveis.id,
      codigo: s.imoveis.codigo,
      titulo: s.imoveis.titulo,
      condominio: s.imoveis.condominio,
      bairro: s.imoveis.bairro,
      valor: s.imoveis.valorAnunciado,
      areaConstruida: s.imoveis.areaConstruida,
      suites: s.imoveis.suites,
      vagas: s.imoveis.vagas,
      status: s.imoveis.status,
      capa: capaSub,
      totalFotos: sql<number>`(select count(*)::int from imovel_fotos f where f.imovel_id = "imoveis"."id")`,
      ativos: sql<number>`(select count(*)::int from oportunidades o where o.imovel_id = "imoveis"."id" and o.etapa not in ('ganho','perdido'))`,
      visitas: sql<number>`(select count(*)::int from visitas v where v.imovel_id = "imoveis"."id" and v.status = 'realizada')`,
    })
    .from(s.imoveis)
    .orderBy(desc(s.imoveis.valorAnunciado))
}

export async function getImovel(u: UsuarioAtual, id: string) {
  const db = await getDb()
  const imovel = await db.query.imoveis.findFirst({
    where: eq(s.imoveis.id, id),
    with: {
      fotos: { orderBy: [desc(s.imovelFotos.capa), asc(s.imovelFotos.ordem)] },
      ...(pode.verDadosPrivados(u) ? { privado: true as const } : {}),
    },
  })
  if (!imovel) notFound()
  const [funil, documentos] = await Promise.all([
    db
      .select({ etapa: s.oportunidades.etapa, n: sql<number>`count(*)::int` })
      .from(s.oportunidades)
      .where(and(eq(s.oportunidades.imovelId, id), escopoOportunidades(u)))
      .groupBy(s.oportunidades.etapa),
    getDocumentos({ imovelId: id }),
  ])
  return {
    ...imovel,
    privado: "privado" in imovel ? (imovel.privado as typeof s.imovelPrivado.$inferSelect | null) : null,
    funil,
    documentos,
  }
}

export async function getImoveisParaSelecao() {
  const db = await getDb()
  return db
    .select({
      id: s.imoveis.id,
      titulo: s.imoveis.titulo,
      codigo: s.imoveis.codigo,
      condominio: s.imoveis.condominio,
      valor: s.imoveis.valorAnunciado,
      capa: capaSub,
    })
    .from(s.imoveis)
    .where(inArray(s.imoveis.status, ["ativo", "reservado"]))
    .orderBy(asc(s.imoveis.titulo))
}

/* ─── Documentos ────────────────────────────────────────────────────── */

export async function getDocumentos(filtro: { leadId: string } | { imovelId: string }) {
  const db = await getDb()
  return db
    .select({
      id: s.documentos.id,
      categoria: s.documentos.categoria,
      nome: s.documentos.nome,
      mime: s.documentos.mime,
      tamanho: s.documentos.tamanho,
      criadoEm: s.documentos.criadoEm,
      enviadoPor: s.usuarios.nome,
    })
    .from(s.documentos)
    .leftJoin(s.usuarios, eq(s.usuarios.id, s.documentos.enviadoPorId))
    .where("leadId" in filtro ? eq(s.documentos.leadId, filtro.leadId) : eq(s.documentos.imovelId, filtro.imovelId))
    .orderBy(desc(s.documentos.criadoEm))
}

export type DocumentoItem = Awaited<ReturnType<typeof getDocumentos>>[number]

/* ─── Configurações ─────────────────────────────────────────────────── */

export async function getModelos(canal?: CanalMensagem, apenasAtivos = false) {
  const db = await getDb()
  return db
    .select()
    .from(s.modelosMensagem)
    .where(and(canal ? eq(s.modelosMensagem.canal, canal) : undefined, apenasAtivos ? eq(s.modelosMensagem.ativo, true) : undefined))
    .orderBy(asc(s.modelosMensagem.canal), asc(s.modelosMensagem.ordem), asc(s.modelosMensagem.nome))
}

export async function getRegrasCadencia() {
  const db = await getDb()
  const regras = await db.select().from(s.cadenciaRegras).orderBy(asc(s.cadenciaRegras.diasUteis), asc(s.cadenciaRegras.ordem))
  const ordemEtapa = new Map(ETAPAS.map((e, i) => [e.id, i]))
  return regras.sort((a, b) => ordemEtapa.get(a.etapa)! - ordemEtapa.get(b.etapa)!)
}

export async function getIntegracoes() {
  const db = await getDb()
  const [eventos, mapeamentos] = await Promise.all([
    db
      .select({
        id: s.webhookEventos.id,
        fonte: s.webhookEventos.fonte,
        status: s.webhookEventos.status,
        erro: s.webhookEventos.erro,
        recebidoEm: s.webhookEventos.recebidoEm,
        oportunidadeId: s.webhookEventos.oportunidadeId,
        lead: s.leads.nome,
      })
      .from(s.webhookEventos)
      .leftJoin(s.oportunidades, eq(s.oportunidades.id, s.webhookEventos.oportunidadeId))
      .leftJoin(s.leads, eq(s.leads.id, s.oportunidades.leadId))
      .orderBy(desc(s.webhookEventos.recebidoEm))
      .limit(25),
    db
      .select({
        id: s.integracaoMapeamentos.id,
        tipo: s.integracaoMapeamentos.tipo,
        chave: s.integracaoMapeamentos.chave,
        rotulo: s.integracaoMapeamentos.rotulo,
        imovel: s.imoveis.titulo,
        codigo: s.imoveis.codigo,
      })
      .from(s.integracaoMapeamentos)
      .innerJoin(s.imoveis, eq(s.imoveis.id, s.integracaoMapeamentos.imovelId))
      .orderBy(asc(s.imoveis.titulo), asc(s.integracaoMapeamentos.tipo)),
  ])
  return { eventos, mapeamentos }
}

export async function getMinhasInscricoesPush(u: UsuarioAtual) {
  const db = await getDb()
  return db
    .select({ id: s.pushInscricoes.id, dispositivo: s.pushInscricoes.dispositivo, criadoEm: s.pushInscricoes.criadoEm, endpoint: s.pushInscricoes.endpoint })
    .from(s.pushInscricoes)
    .where(eq(s.pushInscricoes.usuarioId, u.id))
    .orderBy(desc(s.pushInscricoes.criadoEm))
}

/* ─── Apoio ─────────────────────────────────────────────────────────── */

export async function getEquipe() {
  const db = await getDb()
  return db
    .select({ id: s.usuarios.id, nome: s.usuarios.nome, papel: s.usuarios.papel })
    .from(s.usuarios)
    .where(eq(s.usuarios.ativo, true))
    .orderBy(asc(s.usuarios.nome))
}

export async function getMotivosPerda() {
  const db = await getDb()
  return db.select().from(s.motivosPerda).orderBy(asc(s.motivosPerda.ordem))
}

/** Novos leads sem primeiro contato (para o vigia de alertas no navegador). */
export async function getAlertasNovos() {
  const db = await getDb()
  return db
    .select({
      id: s.oportunidades.id,
      entrouEm: s.oportunidades.entrouEm,
      lead: s.leads.nome,
      imovel: s.imoveis.titulo,
    })
    .from(s.oportunidades)
    .innerJoin(s.leads, eq(s.leads.id, s.oportunidades.leadId))
    .leftJoin(s.imoveis, eq(s.imoveis.id, s.oportunidades.imovelId))
    .where(and(eq(s.oportunidades.etapa, "novo"), isNull(s.oportunidades.primeiroContatoEm), isNull(s.leads.anonimizadoEm), isNotNull(s.oportunidades.entrouEm)))
    .orderBy(desc(s.oportunidades.entrouEm))
    .limit(50)
}

/* ─── Propostas ─────────────────────────────────────────────────────── */

export async function getPropostas(u: UsuarioAtual, filtro: "abertas" | "todas" = "todas") {
  const db = await getDb()
  return db
    .select({
      id: s.propostas.id,
      valor: s.propostas.valor,
      valorAnunciado: s.propostas.valorAnunciado,
      valorContraproposta: s.propostas.valorContraproposta,
      valorFechado: s.propostas.valorFechado,
      formaPagamento: s.propostas.formaPagamento,
      status: s.propostas.status,
      validaAte: s.propostas.validaAte,
      criadoEm: s.propostas.criadoEm,
      respondidaEm: s.propostas.respondidaEm,
      oportunidadeId: s.propostas.oportunidadeId,
      etapa: s.oportunidades.etapa,
      lead: s.leads.nome,
      imovel: { titulo: s.imoveis.titulo, codigo: s.imoveis.codigo, capa: capaSub },
      criadoPor: s.usuarios.nome,
    })
    .from(s.propostas)
    .innerJoin(s.oportunidades, eq(s.oportunidades.id, s.propostas.oportunidadeId))
    .innerJoin(s.leads, eq(s.leads.id, s.oportunidades.leadId))
    .innerJoin(s.imoveis, eq(s.imoveis.id, s.propostas.imovelId))
    .leftJoin(s.usuarios, eq(s.usuarios.id, s.propostas.criadoPorId))
    .where(and(escopoOportunidades(u), isNull(s.leads.anonimizadoEm), filtro === "abertas" ? inArray(s.propostas.status, PROPOSTA_EM_ABERTO) : undefined))
    .orderBy(desc(s.propostas.criadoEm))
}

export type PropostaLinha = Awaited<ReturnType<typeof getPropostas>>[number]

/** Proposta completa, para a versão em PDF. */
export async function getProposta(u: UsuarioAtual, id: string) {
  const db = await getDb()
  const p = await db.query.propostas.findFirst({
    where: eq(s.propostas.id, id),
    with: {
      imovel: true,
      criadoPor: { columns: { nome: true } },
      oportunidade: { with: { lead: true, corretor: { columns: { nome: true } } } },
    },
  })
  if (!p || p.oportunidade.lead.anonimizadoEm) notFound()
  if (!pode.verTodosLeads(u) && p.oportunidade.corretorId !== u.id) notFound()
  return p
}

/* ─── Dashboard ─────────────────────────────────────────────────────── */

function contar<T>(itens: T[], chave: (i: T) => string) {
  const m = new Map<string, number>()
  for (const i of itens) m.set(chave(i), (m.get(chave(i)) ?? 0) + 1)
  return [...m.entries()].map(([nome, n]) => ({ nome, n })).sort((a, b) => b.n - a.n)
}
const normCampanha = (c: string | null | undefined) => (c ?? "").trim().toLowerCase()

export async function getDashboard(u: UsuarioAtual, periodo: Periodo) {
  const db = await getDb()
  const { inicio, fim, anterior, meses } = intervaloPeriodo(periodo)
  const escopo = escopoOportunidades(u)
  const entre = (col: typeof s.oportunidades.entrouEm | typeof s.oportunidades.etapaDesde, de: Date, ate: Date) => and(gte(col, de), lt(col, ate))

  const ops = await db
    .select({
      id: s.oportunidades.id,
      etapa: s.oportunidades.etapa,
      origem: s.oportunidades.origem,
      origemDetalhe: s.oportunidades.origemDetalhe,
      entrouEm: s.oportunidades.entrouEm,
      primeiroContatoEm: s.oportunidades.primeiroContatoEm,
      imovel: s.imoveis.titulo,
    })
    .from(s.oportunidades)
    .leftJoin(s.imoveis, eq(s.imoveis.id, s.oportunidades.imovelId))
    .where(and(escopo, entre(s.oportunidades.entrouEm, inicio, fim)))

  const semana = intervalo("semana", hojeIso())
  const [[ant], historico, perdas, ganhos, abertas, visitas] = await Promise.all([
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(s.oportunidades)
      .where(and(escopo, entre(s.oportunidades.entrouEm, anterior.inicio, anterior.fim))),
    ops.length
      ? db
          .select({ oportunidadeId: s.etapasHistorico.oportunidadeId, para: s.etapasHistorico.para })
          .from(s.etapasHistorico)
          .where(inArray(s.etapasHistorico.oportunidadeId, ops.map((o) => o.id)))
      : Promise.resolve([]),
    db
      .select({ motivo: s.oportunidades.motivoPerda, n: sql<number>`count(*)::int` })
      .from(s.oportunidades)
      .where(and(escopo, eq(s.oportunidades.etapa, "perdido"), entre(s.oportunidades.etapaDesde, inicio, fim)))
      .groupBy(s.oportunidades.motivoPerda)
      .orderBy(desc(sql`count(*)`)),
    db
      .select({
        id: s.oportunidades.id,
        valor: sql<number | null>`coalesce((select p.valor_fechado from propostas p where p.oportunidade_id = "oportunidades"."id" and p.status = 'aceita' order by p.respondida_em desc limit 1), "imoveis"."valor_anunciado")::float`,
      })
      .from(s.oportunidades)
      .leftJoin(s.imoveis, eq(s.imoveis.id, s.oportunidades.imovelId))
      .where(and(escopo, eq(s.oportunidades.etapa, "ganho"), entre(s.oportunidades.etapaDesde, inicio, fim))),
    db
      .select({
        id: s.propostas.id,
        oportunidadeId: s.propostas.oportunidadeId,
        valor: s.propostas.valor,
        valorAnunciado: s.propostas.valorAnunciado,
        valorContraproposta: s.propostas.valorContraproposta,
        status: s.propostas.status,
        criadoEm: s.propostas.criadoEm,
        lead: s.leads.nome,
        imovel: s.imoveis.titulo,
      })
      .from(s.propostas)
      .innerJoin(s.oportunidades, eq(s.oportunidades.id, s.propostas.oportunidadeId))
      .innerJoin(s.leads, eq(s.leads.id, s.oportunidades.leadId))
      .innerJoin(s.imoveis, eq(s.imoveis.id, s.propostas.imovelId))
      .where(and(escopo, inArray(s.propostas.status, PROPOSTA_EM_ABERTO)))
      .orderBy(asc(s.propostas.criadoEm)),
    db
      .select({ status: s.visitas.status, agendadaPara: s.visitas.agendadaPara })
      .from(s.visitas)
      .innerJoin(s.oportunidades, eq(s.oportunidades.id, s.visitas.oportunidadeId))
      .where(and(escopo, gte(s.visitas.agendadaPara, semana.inicio), lt(s.visitas.agendadaPara, semana.fim), ne(s.visitas.status, "cancelada"))),
  ])

  // Tempo até o primeiro contato, em minutos de expediente. Importados de planilha não contam:
  // o contato aconteceu antes do CRM e não tem horário real.
  const tempos = ops
    .filter((o) => o.primeiroContatoEm && o.origemDetalhe?.fonte !== "planilha")
    .map((o) => msDeExpediente(o.entrouEm, o.primeiroContatoEm!) / 60_000)

  const caminhos = new Map(ops.map((o) => [o.id, [o.etapa, ...historico.filter((h) => h.oportunidadeId === o.id).map((h) => h.para)]]))
  const idxVisita = ETAPAS_FUNIL.indexOf("visita_realizada")
  const visitou = (id: string) => caminhos.get(id)!.some((e) => ETAPAS_FUNIL.indexOf(e) >= idxVisita)

  // Custo por lead: investimento lançado nos meses do período, por origem e campanha.
  // Campanha vazia = investimento geral da origem (divide por todos os leads dela).
  let custo: { linhas: { origem: s.Origem; campanha: string; valor: number; leads: number; cpl: number | null; visitaram: number; ganhos: number }[]; total: number; leadsPagos: number; cpl: number | null } | null = null
  if (pode.verDadosPrivados(u)) {
    const inv = await db.select().from(s.investimentos).where(inArray(s.investimentos.mes, meses))
    const grupos = new Map<string, { origem: s.Origem; campanha: string; valor: number }>()
    for (const i of inv) {
      const k = `${i.origem}|${normCampanha(i.campanha)}`
      const g = grupos.get(k) ?? { origem: i.origem, campanha: i.campanha, valor: 0 }
      g.valor += i.valor
      grupos.set(k, g)
    }
    const linhas = [...grupos.values()].map((g) => {
      const dela = ops.filter((o) => o.origem === g.origem && (!g.campanha || normCampanha(o.origemDetalhe?.campanha) === normCampanha(g.campanha)))
      return {
        ...g,
        leads: dela.length,
        cpl: dela.length ? g.valor / dela.length : null,
        visitaram: dela.filter((o) => visitou(o.id)).length,
        ganhos: dela.filter((o) => o.etapa === "ganho").length,
      }
    })
    const origensPagas = new Set(linhas.map((l) => l.origem))
    const total = linhas.reduce((a, l) => a + l.valor, 0)
    const leadsPagos = ops.filter((o) => origensPagas.has(o.origem)).length
    custo = { linhas: linhas.sort((a, b) => b.valor - a.valor), total, leadsPagos, cpl: leadsPagos ? total / leadsPagos : null }
  }

  const agora = Date.now()
  return {
    leads: { total: ops.length, anterior: ant?.n ?? 0, semContato: ops.filter((o) => !o.primeiroContatoEm).length },
    porOrigem: contar(ops, (o) => ORIGENS[o.origem]),
    porImovel: contar(ops, (o) => o.imovel ?? "A definir"),
    resposta: {
      mediana: mediana(tempos),
      dentroSla: tempos.filter((t) => t <= SLA_MINUTOS).length,
      medidos: tempos.length,
    },
    funil: alcancePorEtapa([...caminhos.values()]),
    perdas: perdas.map((p) => ({ nome: p.motivo ?? "Sem motivo", n: p.n })),
    ganhos: { n: ganhos.length, valor: ganhos.reduce((a, g) => a + (g.valor ?? 0), 0) },
    propostasAbertas: abertas,
    visitasSemana: {
      total: visitas.length,
      realizadas: visitas.filter((v) => v.status === "realizada").length,
      aRealizar: visitas.filter((v) => v.status === "agendada" && v.agendadaPara.getTime() > agora).length,
      naoCompareceu: visitas.filter((v) => v.status === "nao_compareceu").length,
    },
    custo,
  }
}

export type Dashboard = Awaited<ReturnType<typeof getDashboard>>

/** Investimentos lançados nos meses (para conferir e corrigir) e campanhas que já trouxeram leads (para sugerir o nome). */
export async function getInvestimentos(meses: string[]) {
  const db = await getDb()
  const [lancados, campanhas] = await Promise.all([
    db
      .select()
      .from(s.investimentos)
      .where(inArray(s.investimentos.mes, meses))
      .orderBy(desc(s.investimentos.mes), asc(s.investimentos.origem), asc(s.investimentos.campanha)),
    db
      .selectDistinct({ campanha: sql<string>`${s.oportunidades.origemDetalhe}->>'campanha'` })
      .from(s.oportunidades)
      .where(sql`${s.oportunidades.origemDetalhe}->>'campanha' is not null and ${s.oportunidades.entrouEm} > now() - interval '12 months'`),
  ])
  return { lancados, campanhas: campanhas.map((c) => c.campanha).filter(Boolean).sort() }
}
