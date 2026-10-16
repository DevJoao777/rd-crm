import type { Etapa, InteracaoTipo, Origem, Papel, PropostaStatus, Temperatura } from "@/db/schema"

export const ETAPAS: { id: Etapa; nome: string; curto: string }[] = [
  { id: "novo", nome: "Novo lead", curto: "Novo" },
  { id: "primeiro_contato", nome: "Primeiro contato", curto: "Contato" },
  { id: "qualificado", nome: "Qualificado", curto: "Qualificado" },
  { id: "visita_agendada", nome: "Visita agendada", curto: "Visita agend." },
  { id: "visita_realizada", nome: "Visita realizada", curto: "Visitou" },
  { id: "proposta", nome: "Proposta", curto: "Proposta" },
  { id: "negociacao", nome: "Negociação", curto: "Negociação" },
  { id: "ganho", nome: "Ganho", curto: "Ganho" },
  { id: "perdido", nome: "Perdido", curto: "Perdido" },
  { id: "nutricao", nome: "Em nutrição", curto: "Nutrição" },
]

/** Etapas que aparecem como colunas cheias no Kanban. */
export const ETAPAS_ATIVAS: Etapa[] = [
  "novo",
  "primeiro_contato",
  "qualificado",
  "visita_agendada",
  "visita_realizada",
  "proposta",
  "negociacao",
]

/** Etapas de saída do funil: aparecem como zonas compactas no fim do quadro. */
export const ETAPAS_SAIDA: Etapa[] = ["nutricao", "ganho", "perdido"]

export const nomeEtapa = (e: Etapa) => ETAPAS.find((x) => x.id === e)?.nome ?? e

export const ORIGENS: Record<Origem, string> = {
  meta_form: "Meta · formulário",
  landing_page: "Landing page",
  whatsapp: "WhatsApp",
  indicacao: "Indicação",
  parceiro: "Corretor parceiro",
  investidor: "Rede de investidores",
  outro: "Outro",
}

export const TEMPERATURAS: Record<Temperatura, string> = {
  fria: "Fria",
  morna: "Morna",
  quente: "Quente",
}

export const PAPEIS: Record<Papel, string> = {
  admin: "Sócio · Admin",
  pre_venda: "Pré-venda",
  corretor: "Corretor",
}

export const FORMAS_PAGAMENTO = {
  a_vista: "À vista",
  financiamento: "Financiamento",
  parcelado_direto: "Parcelado direto",
  permuta_mais_saldo: "Permuta + saldo",
  a_definir: "A definir",
} as const

export const PRAZOS_COMPRA = {
  imediato: "Imediato",
  ate_3_meses: "Até 3 meses",
  "3_a_6_meses": "3 a 6 meses",
  "6_a_12_meses": "6 a 12 meses",
  sem_prazo: "Sem prazo definido",
} as const

export const INTERACAO_TIPOS: Record<InteracaoTipo, string> = {
  ligacao: "Ligação",
  whatsapp: "WhatsApp",
  email: "E-mail",
  nota: "Nota",
  visita: "Visita",
  proposta: "Proposta",
  etapa: "Mudança de etapa",
  sistema: "Sistema",
}

/** Interações que contam como primeiro contato (param o cronômetro de SLA). */
export const TIPOS_CONTATO: InteracaoTipo[] = ["ligacao", "whatsapp", "email"]

/* ─── Fase 2: pós-visita, documentos, integrações ─────────────────── */

export const OBJECOES = [
  "Preço",
  "Localização",
  "Tamanho ou planta",
  "Acabamento",
  "Taxa de condomínio",
  "Forma de pagamento",
  "Precisa vender outro imóvel",
  "Decisão depende de outra pessoa",
  "Prazo",
] as const

export const PROXIMOS_PASSOS = {
  enviar_proposta: "Preparar proposta",
  segunda_visita: "Agendar segunda visita",
  enviar_material: "Enviar material complementar",
  aguardar_retorno: "Aguardar retorno do cliente",
  nutrir: "Nutrir a longo prazo",
} as const
export type ProximoPasso = keyof typeof PROXIMOS_PASSOS

export const CATEGORIAS_DOC_IMOVEL = {
  planta: "Planta",
  memorial: "Memorial descritivo",
  documento: "Documentação (matrícula, IPTU)",
  outro: "Outro",
} as const

export const CATEGORIAS_DOC_LEAD = {
  pessoal: "Documento pessoal",
  proposta: "Proposta",
  contrato: "Contrato",
  comprovante: "Comprovante",
  outro: "Outro",
} as const

export const IDENTIFICACAO_IMOVEL = {
  codigo: "pelo código do imóvel",
  mapeamento: "pelo mapeamento da campanha",
  texto: "pelo nome do imóvel ou condomínio",
  manual: "manualmente",
} as const

export const CAMPOS_IMPORTACAO = {
  nome: "Nome",
  telefone: "Telefone",
  email: "E-mail",
  imovel: "Imóvel (código ou título)",
  origem: "Origem",
  campanha: "Campanha",
  observacao: "Observação",
  data: "Data de entrada",
} as const
export type CampoImportacao = keyof typeof CAMPOS_IMPORTACAO

/* ─── Fase 3: propostas e dashboard ───────────────────────────────── */

export const STATUS_PROPOSTA: Record<PropostaStatus, string> = {
  aberta: "Aguardando resposta",
  contraproposta: "Contraproposta",
  aceita: "Aceita",
  recusada: "Recusada",
  cancelada: "Cancelada",
  substituida: "Substituída",
}

/** Propostas ainda em jogo: contam em "propostas abertas" e só pode haver uma por card. */
export const PROPOSTA_EM_ABERTO: PropostaStatus[] = ["aberta", "contraproposta"]

/** Diferença para o valor anunciado: pct -0.071 = 7,1% abaixo. */
export function comparacaoProposta(valor: number, anunciado: number) {
  const dif = valor - anunciado
  return { dif, pct: anunciado ? dif / anunciado : 0 }
}

/** "7,1% abaixo do anunciado" · "igual ao anunciado" · "2% acima do anunciado" */
export function textoComparacao(valor: number, anunciado: number) {
  const { pct } = comparacaoProposta(valor, anunciado)
  if (Math.abs(pct) < 0.0005) return "igual ao anunciado"
  const p = Math.abs(pct * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })
  return `${p}% ${pct < 0 ? "abaixo" : "acima"} do anunciado`
}

/** Caminho do funil, na ordem, para a conversão entre etapas. */
export const ETAPAS_FUNIL: Etapa[] = ["novo", "primeiro_contato", "qualificado", "visita_agendada", "visita_realizada", "proposta", "negociacao", "ganho"]
