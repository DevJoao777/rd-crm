import { relations, sql } from "drizzle-orm"
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"

/* ─── Enums ─────────────────────────────────────────────────────────────── */

export const papelEnum = pgEnum("papel", ["admin", "pre_venda", "corretor"])

export const imovelStatusEnum = pgEnum("imovel_status", ["ativo", "reservado", "vendido"])

export const etapaEnum = pgEnum("etapa", [
  "novo",
  "primeiro_contato",
  "qualificado",
  "visita_agendada",
  "visita_realizada",
  "proposta",
  "negociacao",
  "ganho",
  "perdido",
  "nutricao",
])

export const origemEnum = pgEnum("origem", [
  "meta_form",
  "landing_page",
  "whatsapp",
  "indicacao",
  "parceiro",
  "investidor",
  "outro",
])

export const temperaturaEnum = pgEnum("temperatura", ["fria", "morna", "quente"])

export const formaPagamentoEnum = pgEnum("forma_pagamento", [
  "a_vista",
  "financiamento",
  "parcelado_direto",
  "permuta_mais_saldo",
  "a_definir",
])

export const prazoCompraEnum = pgEnum("prazo_compra", [
  "imediato",
  "ate_3_meses",
  "3_a_6_meses",
  "6_a_12_meses",
  "sem_prazo",
])

export const interacaoTipoEnum = pgEnum("interacao_tipo", [
  "ligacao",
  "whatsapp",
  "email",
  "nota",
  "visita",
  "proposta",
  "etapa",
  "sistema",
])

export const visitaStatusEnum = pgEnum("visita_status", [
  "agendada",
  "realizada",
  "cancelada",
  "nao_compareceu",
])

/* ─── Usuários e sessões ────────────────────────────────────────────────── */

// Na migração para o Supabase, `id` passa a referenciar auth.users e
// `senha_hash` deixa de existir (o Supabase Auth cuida da senha).
export const usuarios = pgTable("usuarios", {
  id: uuid("id").primaryKey().defaultRandom(),
  nome: text("nome").notNull(),
  email: text("email").notNull().unique(),
  telefone: text("telefone"),
  papel: papelEnum("papel").notNull(),
  senhaHash: text("senha_hash").notNull(),
  ativo: boolean("ativo").notNull().default(true),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
})

export const sessoes = pgTable("sessoes", {
  id: text("id").primaryKey(),
  usuarioId: uuid("usuario_id")
    .notNull()
    .references(() => usuarios.id, { onDelete: "cascade" }),
  expiraEm: timestamp("expira_em", { withTimezone: true }).notNull(),
})

/* ─── Imóveis ───────────────────────────────────────────────────────────── */

export const imoveis = pgTable("imoveis", {
  id: uuid("id").primaryKey().defaultRandom(),
  codigo: text("codigo").notNull().unique(),
  titulo: text("titulo").notNull(),
  tipo: text("tipo").notNull().default("Casa"),
  condominio: text("condominio"),
  bairro: text("bairro").notNull(),
  cidade: text("cidade").notNull().default("Cuiabá"),
  valorAnunciado: numeric("valor_anunciado", { precision: 14, scale: 2, mode: "number" }).notNull(),
  areaConstruida: numeric("area_construida", { precision: 10, scale: 2, mode: "number" }),
  areaTerreno: numeric("area_terreno", { precision: 10, scale: 2, mode: "number" }),
  quartos: integer("quartos"),
  suites: integer("suites"),
  vagas: integer("vagas"),
  caracteristicas: text("caracteristicas").array().notNull().default(sql`'{}'::text[]`),
  descricao: text("descricao"),
  tourVirtualUrl: text("tour_virtual_url"),
  videoUrl: text("video_url"),
  status: imovelStatusEnum("status").notNull().default("ativo"),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
})

// Dados sensíveis separados para que só Admin leia (RLS por tabela no Supabase).
export const imovelPrivado = pgTable("imovel_privado", {
  imovelId: uuid("imovel_id")
    .primaryKey()
    .references(() => imoveis.id, { onDelete: "cascade" }),
  proprietarioNome: text("proprietario_nome"),
  proprietarioTelefone: text("proprietario_telefone"),
  comissaoPercentual: numeric("comissao_percentual", { precision: 5, scale: 2, mode: "number" }),
  observacoes: text("observacoes"),
})

export const imovelFotos = pgTable(
  "imovel_fotos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    imovelId: uuid("imovel_id")
      .notNull()
      .references(() => imoveis.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    ordem: integer("ordem").notNull().default(0),
    capa: boolean("capa").notNull().default(false),
  },
  (t) => [index("imovel_fotos_imovel_idx").on(t.imovelId)],
)

/* ─── Leads (pessoas) e oportunidades (cards do funil) ──────────────────── */

export const leads = pgTable(
  "leads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nome: text("nome").notNull(),
    telefone: text("telefone").notNull(), // E.164, chave de deduplicação
    email: text("email"),
    // Qualificação é da pessoa: vale para qualquer imóvel que ela considere.
    capacidadeCompra: numeric("capacidade_compra", { precision: 14, scale: 2, mode: "number" }),
    formaPagamento: formaPagamentoEnum("forma_pagamento"),
    prazoCompra: prazoCompraEnum("prazo_compra"),
    motivacao: text("motivacao"),
    temPermuta: boolean("tem_permuta"),
    permutaDescricao: text("permuta_descricao"),
    // LGPD
    consentimentoEm: timestamp("consentimento_em", { withTimezone: true }),
    consentimentoTexto: text("consentimento_texto"),
    consentimentoOrigem: text("consentimento_origem"),
    anonimizadoEm: timestamp("anonimizado_em", { withTimezone: true }),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("leads_telefone_uidx").on(t.telefone).where(sql`${t.anonimizadoEm} is null`)],
)

export const oportunidades = pgTable(
  "oportunidades",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    leadId: uuid("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    // Nulo = "imóvel a definir" (lead que chegou sem pista do imóvel; vai para triagem).
    imovelId: uuid("imovel_id").references(() => imoveis.id),
    // Como o imóvel foi identificado: codigo | mapeamento | texto | manual
    imovelIdentificadoPor: text("imovel_identificado_por"),
    etapa: etapaEnum("etapa").notNull().default("novo"),
    etapaDesde: timestamp("etapa_desde", { withTimezone: true }).notNull().defaultNow(),
    motivoPerda: text("motivo_perda"),
    temperatura: temperaturaEnum("temperatura"),
    responsavelId: uuid("responsavel_id").references(() => usuarios.id),
    corretorId: uuid("corretor_id").references(() => usuarios.id),
    origem: origemEnum("origem").notNull(),
    origemDetalhe: jsonb("origem_detalhe").$type<{
      campanha?: string
      anuncio?: string
      formulario?: string
      pagina?: string
      utm?: Record<string, string>
      respostas?: Record<string, string>
      indicadoPor?: string
      fonte?: string
    }>(),
    entrouEm: timestamp("entrou_em", { withTimezone: true }).notNull().defaultNow(),
    primeiroContatoEm: timestamp("primeiro_contato_em", { withTimezone: true }),
    // Quando o alerta de SLA estourado foi enviado (evita repetir a notificação)
    slaAlertadoEm: timestamp("sla_alertado_em", { withTimezone: true }),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("oportunidades_etapa_idx").on(t.etapa),
    index("oportunidades_lead_idx").on(t.leadId),
    index("oportunidades_responsavel_idx").on(t.responsavelId),
  ],
)

// Gravado desde o primeiro dia: é a base da conversão entre etapas no dashboard.
export const etapasHistorico = pgTable(
  "etapas_historico",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    oportunidadeId: uuid("oportunidade_id")
      .notNull()
      .references(() => oportunidades.id, { onDelete: "cascade" }),
    de: etapaEnum("de"),
    para: etapaEnum("para").notNull(),
    porId: uuid("por_id").references(() => usuarios.id),
    em: timestamp("em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("etapas_historico_oportunidade_idx").on(t.oportunidadeId)],
)

/* ─── Histórico, tarefas e visitas ──────────────────────────────────────── */

export const interacoes = pgTable(
  "interacoes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    leadId: uuid("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    oportunidadeId: uuid("oportunidade_id").references(() => oportunidades.id, {
      onDelete: "cascade",
    }),
    tipo: interacaoTipoEnum("tipo").notNull(),
    descricao: text("descricao").notNull(),
    metadados: jsonb("metadados").$type<Record<string, unknown>>(),
    autorId: uuid("autor_id").references(() => usuarios.id),
    em: timestamp("em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("interacoes_lead_idx").on(t.leadId, t.em)],
)

export const tarefas = pgTable(
  "tarefas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    oportunidadeId: uuid("oportunidade_id").references(() => oportunidades.id, {
      onDelete: "cascade",
    }),
    titulo: text("titulo").notNull(),
    venceEm: timestamp("vence_em", { withTimezone: true }).notNull(),
    responsavelId: uuid("responsavel_id")
      .notNull()
      .references(() => usuarios.id),
    concluidaEm: timestamp("concluida_em", { withTimezone: true }),
    origem: text("origem").notNull().default("manual"), // manual | cadencia | visita
    // Regra de cadência que gerou a tarefa (origem = cadencia)
    regraId: uuid("regra_id").references(() => cadenciaRegras.id, { onDelete: "set null" }),
    // Visita a que a tarefa se refere (ex.: confirmar na véspera)
    visitaId: uuid("visita_id").references(() => visitas.id, { onDelete: "cascade" }),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("tarefas_responsavel_idx").on(t.responsavelId, t.venceEm),
    index("tarefas_oportunidade_idx").on(t.oportunidadeId),
  ],
)

export const visitas = pgTable(
  "visitas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    oportunidadeId: uuid("oportunidade_id")
      .notNull()
      .references(() => oportunidades.id, { onDelete: "cascade" }),
    imovelId: uuid("imovel_id")
      .notNull()
      .references(() => imoveis.id),
    agendadaPara: timestamp("agendada_para", { withTimezone: true }).notNull(),
    duracaoMin: integer("duracao_min").notNull().default(60),
    conduzidaPorId: uuid("conduzida_por_id").references(() => usuarios.id),
    status: visitaStatusEnum("status").notNull().default("agendada"),
    observacoes: text("observacoes"), // antes da visita (preparação)
    // Pós-visita
    temperatura: temperaturaEnum("temperatura"),
    objecoes: text("objecoes").array().notNull().default(sql`'{}'::text[]`),
    objecoesDetalhe: text("objecoes_detalhe"),
    proximoPasso: text("proximo_passo"),
    feedback: text("feedback"),
    realizadaEm: timestamp("realizada_em", { withTimezone: true }),
    registradoPorId: uuid("registrado_por_id").references(() => usuarios.id),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("visitas_agendada_idx").on(t.agendadaPara)],
)

export const motivosPerda = pgTable("motivos_perda", {
  id: uuid("id").primaryKey().defaultRandom(),
  nome: text("nome").notNull().unique(),
  ordem: integer("ordem").notNull().default(0),
})

/* ─── Fase 2: cadências, modelos, documentos, integrações, push ────────── */

// Ao entrar na etapa, cria a tarefa "titulo" para D + diasUteis, às "hora" (Cuiabá).
export const cadenciaRegras = pgTable("cadencia_regras", {
  id: uuid("id").primaryKey().defaultRandom(),
  etapa: etapaEnum("etapa").notNull(),
  diasUteis: integer("dias_uteis").notNull(),
  hora: integer("hora").notNull().default(10),
  titulo: text("titulo").notNull(),
  // Quem recebe: "responsavel" (pré-venda do card) ou "corretor"
  para: text("para").notNull().default("responsavel"),
  ativo: boolean("ativo").notNull().default(true),
  ordem: integer("ordem").notNull().default(0),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
})

export const canalMensagemEnum = pgEnum("canal_mensagem", ["whatsapp", "email"])

export const modelosMensagem = pgTable("modelos_mensagem", {
  id: uuid("id").primaryKey().defaultRandom(),
  nome: text("nome").notNull(),
  canal: canalMensagemEnum("canal").notNull(),
  etapa: etapaEnum("etapa"), // etapa em que o modelo é sugerido (opcional)
  assunto: text("assunto"), // e-mail
  corpo: text("corpo").notNull(),
  ativo: boolean("ativo").notNull().default(true),
  ordem: integer("ordem").notNull().default(0),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
})

// Arquivos privados: ficam fora de public/ e só saem pela rota autenticada /api/arquivos/[id].
export const documentos = pgTable(
  "documentos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    leadId: uuid("lead_id").references(() => leads.id, { onDelete: "cascade" }),
    imovelId: uuid("imovel_id").references(() => imoveis.id, { onDelete: "cascade" }),
    categoria: text("categoria").notNull(), // planta, documento, memorial, proposta, contrato, pessoal, outro
    nome: text("nome").notNull(), // nome original do arquivo
    caminho: text("caminho").notNull(), // relativo a .data/arquivos
    mime: text("mime").notNull(),
    tamanho: integer("tamanho").notNull(),
    enviadoPorId: uuid("enviado_por_id").references(() => usuarios.id),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("documentos_lead_idx").on(t.leadId), index("documentos_imovel_idx").on(t.imovelId)],
)

// Vincula IDs do Meta (formulário, campanha, conjunto, anúncio) a um imóvel.
export const integracaoMapeamentos = pgTable(
  "integracao_mapeamentos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    fonte: text("fonte").notNull().default("meta"),
    tipo: text("tipo").notNull(), // formulario | campanha | conjunto | anuncio
    chave: text("chave").notNull(),
    rotulo: text("rotulo"),
    imovelId: uuid("imovel_id")
      .notNull()
      .references(() => imoveis.id, { onDelete: "cascade" }),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("integracao_mapeamentos_uidx").on(t.fonte, t.tipo, t.chave)],
)

// Registro de tudo que chega pelo webhook (auditoria, depuração e idempotência).
export const webhookEventos = pgTable(
  "webhook_eventos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    fonte: text("fonte").notNull(), // meta | landing_page | api | simulador
    externoId: text("externo_id"), // leadgen_id do Meta, por exemplo
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    status: text("status").notNull().default("recebido"), // recebido | processado | duplicado | erro
    erro: text("erro"),
    oportunidadeId: uuid("oportunidade_id").references(() => oportunidades.id, { onDelete: "set null" }),
    recebidoEm: timestamp("recebido_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("webhook_eventos_externo_uidx").on(t.fonte, t.externoId)],
)

export const pushInscricoes = pgTable("push_inscricoes", {
  id: uuid("id").primaryKey().defaultRandom(),
  usuarioId: uuid("usuario_id")
    .notNull()
    .references(() => usuarios.id, { onDelete: "cascade" }),
  endpoint: text("endpoint").notNull().unique(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  dispositivo: text("dispositivo"),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
})

// Chave/valor para configurações geradas pelo sistema (ex.: chaves VAPID, token do webhook)
// quando não vierem do ambiente. Variáveis de ambiente sempre têm prioridade.
export const configuracoes = pgTable("configuracoes", {
  chave: text("chave").primaryKey(),
  valor: text("valor").notNull(),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
})

/* ─── Fase 3: propostas e investimento em mídia ─────────────────────────── */

// aberta: enviada ao proprietário, aguardando · contraproposta: proprietário respondeu com outro valor
// substituida: o cliente fez uma nova proposta no lugar desta
export const propostaStatusEnum = pgEnum("proposta_status", ["aberta", "contraproposta", "aceita", "recusada", "cancelada", "substituida"])

export const propostas = pgTable(
  "propostas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    oportunidadeId: uuid("oportunidade_id")
      .notNull()
      .references(() => oportunidades.id, { onDelete: "cascade" }),
    imovelId: uuid("imovel_id")
      .notNull()
      .references(() => imoveis.id),
    valor: numeric("valor", { precision: 14, scale: 2, mode: "number" }).notNull(),
    // Valor anunciado no dia da proposta: a comparação não muda se o preço do imóvel mudar depois.
    valorAnunciado: numeric("valor_anunciado", { precision: 14, scale: 2, mode: "number" }).notNull(),
    formaPagamento: formaPagamentoEnum("forma_pagamento"),
    entrada: numeric("entrada", { precision: 14, scale: 2, mode: "number" }),
    valorPermuta: numeric("valor_permuta", { precision: 14, scale: 2, mode: "number" }),
    permutaDescricao: text("permuta_descricao"),
    condicoes: text("condicoes"), // prazos, parcelas, chaves, documentação
    validaAte: date("valida_ate", { mode: "string" }),
    status: propostaStatusEnum("status").notNull().default("aberta"),
    valorContraproposta: numeric("valor_contraproposta", { precision: 14, scale: 2, mode: "number" }),
    // Valor aceito no fechamento (o da proposta ou o da contraproposta)
    valorFechado: numeric("valor_fechado", { precision: 14, scale: 2, mode: "number" }),
    motivoRecusa: text("motivo_recusa"),
    respondidaEm: timestamp("respondida_em", { withTimezone: true }),
    criadoPorId: uuid("criado_por_id").references(() => usuarios.id),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("propostas_oportunidade_idx").on(t.oportunidadeId), index("propostas_status_idx").on(t.status)],
)

// Investimento manual em mídia, por mês e campanha: base do custo por lead do dashboard.
export const investimentos = pgTable(
  "investimentos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    mes: date("mes", { mode: "string" }).notNull(), // sempre o dia 1 (2026-10-01)
    origem: origemEnum("origem").notNull().default("meta_form"),
    // Mesmo texto que chega em origem_detalhe.campanha; vazio = investimento geral da origem no mês
    campanha: text("campanha").notNull().default(""),
    valor: numeric("valor", { precision: 14, scale: 2, mode: "number" }).notNull(),
    criadoPorId: uuid("criado_por_id").references(() => usuarios.id),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("investimentos_mes_origem_campanha_uidx").on(t.mes, t.origem, t.campanha)],
)

/* ─── Relações (para consultas com `with`) ──────────────────────────────── */

export const imoveisRelations = relations(imoveis, ({ many, one }) => ({
  fotos: many(imovelFotos),
  privado: one(imovelPrivado),
  oportunidades: many(oportunidades),
  documentos: many(documentos),
}))

export const imovelFotosRelations = relations(imovelFotos, ({ one }) => ({
  imovel: one(imoveis, { fields: [imovelFotos.imovelId], references: [imoveis.id] }),
}))

export const imovelPrivadoRelations = relations(imovelPrivado, ({ one }) => ({
  imovel: one(imoveis, { fields: [imovelPrivado.imovelId], references: [imoveis.id] }),
}))

export const leadsRelations = relations(leads, ({ many }) => ({
  oportunidades: many(oportunidades),
  interacoes: many(interacoes),
  documentos: many(documentos),
}))

export const oportunidadesRelations = relations(oportunidades, ({ one, many }) => ({
  lead: one(leads, { fields: [oportunidades.leadId], references: [leads.id] }),
  imovel: one(imoveis, { fields: [oportunidades.imovelId], references: [imoveis.id] }),
  responsavel: one(usuarios, {
    fields: [oportunidades.responsavelId],
    references: [usuarios.id],
    relationName: "responsavel",
  }),
  corretor: one(usuarios, {
    fields: [oportunidades.corretorId],
    references: [usuarios.id],
    relationName: "corretor",
  }),
  tarefas: many(tarefas),
  visitas: many(visitas),
  historico: many(etapasHistorico),
  propostas: many(propostas),
}))

export const propostasRelations = relations(propostas, ({ one }) => ({
  oportunidade: one(oportunidades, { fields: [propostas.oportunidadeId], references: [oportunidades.id] }),
  imovel: one(imoveis, { fields: [propostas.imovelId], references: [imoveis.id] }),
  criadoPor: one(usuarios, { fields: [propostas.criadoPorId], references: [usuarios.id] }),
}))

export const interacoesRelations = relations(interacoes, ({ one }) => ({
  lead: one(leads, { fields: [interacoes.leadId], references: [leads.id] }),
  autor: one(usuarios, { fields: [interacoes.autorId], references: [usuarios.id] }),
  oportunidade: one(oportunidades, {
    fields: [interacoes.oportunidadeId],
    references: [oportunidades.id],
  }),
}))

export const tarefasRelations = relations(tarefas, ({ one }) => ({
  oportunidade: one(oportunidades, {
    fields: [tarefas.oportunidadeId],
    references: [oportunidades.id],
  }),
  responsavel: one(usuarios, { fields: [tarefas.responsavelId], references: [usuarios.id] }),
  visita: one(visitas, { fields: [tarefas.visitaId], references: [visitas.id] }),
}))

export const visitasRelations = relations(visitas, ({ one }) => ({
  oportunidade: one(oportunidades, {
    fields: [visitas.oportunidadeId],
    references: [oportunidades.id],
  }),
  imovel: one(imoveis, { fields: [visitas.imovelId], references: [imoveis.id] }),
  conduzidaPor: one(usuarios, {
    fields: [visitas.conduzidaPorId],
    references: [usuarios.id],
    relationName: "conduzidaPor",
  }),
  registradoPor: one(usuarios, {
    fields: [visitas.registradoPorId],
    references: [usuarios.id],
    relationName: "registradoPor",
  }),
}))

export const documentosRelations = relations(documentos, ({ one }) => ({
  lead: one(leads, { fields: [documentos.leadId], references: [leads.id] }),
  imovel: one(imoveis, { fields: [documentos.imovelId], references: [imoveis.id] }),
  enviadoPor: one(usuarios, { fields: [documentos.enviadoPorId], references: [usuarios.id] }),
}))

export const integracaoMapeamentosRelations = relations(integracaoMapeamentos, ({ one }) => ({
  imovel: one(imoveis, { fields: [integracaoMapeamentos.imovelId], references: [imoveis.id] }),
}))

export const etapasHistoricoRelations = relations(etapasHistorico, ({ one }) => ({
  oportunidade: one(oportunidades, {
    fields: [etapasHistorico.oportunidadeId],
    references: [oportunidades.id],
  }),
  por: one(usuarios, { fields: [etapasHistorico.porId], references: [usuarios.id] }),
}))

export type Usuario = typeof usuarios.$inferSelect
export type Imovel = typeof imoveis.$inferSelect
export type Lead = typeof leads.$inferSelect
export type Oportunidade = typeof oportunidades.$inferSelect
export type Etapa = (typeof etapaEnum.enumValues)[number]
export type Papel = (typeof papelEnum.enumValues)[number]
export type Temperatura = (typeof temperaturaEnum.enumValues)[number]
export type Origem = (typeof origemEnum.enumValues)[number]
export type InteracaoTipo = (typeof interacaoTipoEnum.enumValues)[number]
export type Visita = typeof visitas.$inferSelect
export type CanalMensagem = (typeof canalMensagemEnum.enumValues)[number]
export type ModeloMensagem = typeof modelosMensagem.$inferSelect
export type CadenciaRegra = typeof cadenciaRegras.$inferSelect
export type Documento = typeof documentos.$inferSelect
export type Proposta = typeof propostas.$inferSelect
export type PropostaStatus = (typeof propostaStatusEnum.enumValues)[number]
export type FormaPagamento = (typeof formaPagamentoEnum.enumValues)[number]
