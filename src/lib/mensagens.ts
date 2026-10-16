import { primeiroNome, reais } from "./format"

/*
 * Modelos de mensagem (WhatsApp e e-mail) com variáveis entre chaves.
 * O texto padrão segue o tom da marca (BRAND.md, seção 9): calmo, preciso,
 * sem emoji, sem "imperdível", sem excesso de exclamação.
 */

export const VARIAVEIS = [
  { chave: "primeiro_nome", descricao: "Primeiro nome do lead", exemplo: "Marcelo" },
  { chave: "nome", descricao: "Nome completo do lead", exemplo: "Marcelo Andrade" },
  { chave: "imovel", descricao: "Título do imóvel", exemplo: "Casa Supremo Itália" },
  { chave: "condominio", descricao: "Condomínio", exemplo: "Supremo Itália" },
  { chave: "bairro", descricao: "Bairro", exemplo: "Jardim Itália" },
  { chave: "codigo", descricao: "Código do imóvel", exemplo: "SUP-ITA-14" },
  { chave: "valor", descricao: "Valor anunciado", exemplo: "R$ 2.800.000" },
  { chave: "link_tour", descricao: "Link do tour virtual", exemplo: "https://…" },
  { chave: "link_video", descricao: "Link do vídeo", exemplo: "https://…" },
  { chave: "data_visita", descricao: "Data da próxima visita", exemplo: "sábado, 17/10" },
  { chave: "hora_visita", descricao: "Hora da próxima visita", exemplo: "10:00" },
  { chave: "seu_nome", descricao: "Seu primeiro nome", exemplo: "Luana" },
] as const

export type ChaveVariavel = (typeof VARIAVEIS)[number]["chave"]
export type ContextoMensagem = Partial<Record<ChaveVariavel, string | null | undefined>>

const RE_VARIAVEL = /\{([a-z_]+)\}/g

/** Troca as variáveis pelo contexto. Variável sem valor some sem deixar espaço duplo. */
export function preencherModelo(corpo: string, ctx: ContextoMensagem): string {
  return corpo
    .replace(RE_VARIAVEL, (_, k: string) => (ctx as Record<string, string | null | undefined>)[k] ?? "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ +([,.;:])/g, "$1")
    .replace(/[ \t]+\n/g, "\n")
    .trim()
}

/** Variáveis usadas no texto que não existem (erro de digitação no modelo). */
export function variaveisDesconhecidas(corpo: string): string[] {
  const validas = new Set<string>(VARIAVEIS.map((v) => v.chave))
  return [...new Set([...corpo.matchAll(RE_VARIAVEL)].map((m) => m[1]!))].filter((k) => !validas.has(k))
}

/** Variáveis usadas no texto que estão vazias neste contexto (ex.: imóvel sem tour). */
export function variaveisVazias(corpo: string, ctx: ContextoMensagem): string[] {
  return [...new Set([...corpo.matchAll(RE_VARIAVEL)].map((m) => m[1]!))].filter(
    (k) => !(ctx as Record<string, string | null | undefined>)[k],
  )
}

export function contextoMensagem(dados: {
  lead: { nome: string }
  imovel?: { titulo: string; condominio: string | null; bairro: string; codigo: string; valorAnunciado: number; tourVirtualUrl?: string | null; videoUrl?: string | null } | null
  usuario: { nome: string }
  visita?: { data: string; hora: string } | null
}): ContextoMensagem {
  return {
    primeiro_nome: primeiroNome(dados.lead.nome),
    nome: dados.lead.nome,
    imovel: dados.imovel?.titulo,
    condominio: dados.imovel?.condominio,
    bairro: dados.imovel?.bairro,
    codigo: dados.imovel?.codigo,
    valor: dados.imovel ? reais(dados.imovel.valorAnunciado) : null,
    link_tour: dados.imovel?.tourVirtualUrl,
    link_video: dados.imovel?.videoUrl,
    data_visita: dados.visita?.data,
    hora_visita: dados.visita?.hora,
    seu_nome: primeiroNome(dados.usuario.nome),
  }
}

/** Mensagem padrão do primeiro contato (usada quando não há modelo cadastrado). */
export function mensagemApresentacao(nomeLead: string, nomeUsuario: string, imovel: string | null) {
  return preencherModelo(MODELOS_PADRAO[0]!.corpo, {
    primeiro_nome: primeiroNome(nomeLead),
    seu_nome: primeiroNome(nomeUsuario),
    imovel: imovel ?? "nossos imóveis",
  })
}

/** Mensagem padrão de retomada (usada quando não há modelo cadastrado). */
export function mensagemRetomada(nomeLead: string, nomeUsuario: string, imovel: string | null) {
  return preencherModelo(MODELOS_PADRAO[1]!.corpo, {
    primeiro_nome: primeiroNome(nomeLead),
    seu_nome: primeiroNome(nomeUsuario),
    imovel: imovel ?? "nossos imóveis",
  })
}

type ModeloPadrao = { nome: string; canal: "whatsapp" | "email"; etapa: string | null; assunto?: string; corpo: string }

/** Modelos criados na primeira subida (editáveis em Configurações → Modelos). */
export const MODELOS_PADRAO: ModeloPadrao[] = [
  {
    nome: "Apresentação",
    canal: "whatsapp",
    etapa: "novo",
    corpo:
      "Olá, {primeiro_nome}. Aqui é {seu_nome}, da RD Empreendimentos. Recebemos seu interesse na {imovel}. Posso enviar o vídeo e a ficha técnica do imóvel? Se preferir, me diga o melhor horário para uma ligação.",
  },
  {
    nome: "Retomada",
    canal: "whatsapp",
    etapa: "primeiro_contato",
    corpo:
      "Olá, {primeiro_nome}. {seu_nome}, da RD Empreendimentos. Retomo nosso contato sobre a {imovel}. Ficou alguma dúvida sobre o imóvel ou sobre as condições? Estou à disposição.",
  },
  {
    nome: "Convite para visita",
    canal: "whatsapp",
    etapa: "qualificado",
    corpo: "{primeiro_nome}, podemos agendar uma visita à {imovel}. Qual dia e horário ficam melhores para você nesta semana?",
  },
  {
    nome: "Confirmação de visita",
    canal: "whatsapp",
    etapa: "visita_agendada",
    corpo:
      "Olá, {primeiro_nome}. Confirmo sua visita à {imovel} em {data_visita}, às {hora_visita}. Na véspera envio a localização e as orientações de acesso ao condomínio.",
  },
  {
    nome: "Pós-visita",
    canal: "whatsapp",
    etapa: "visita_realizada",
    corpo:
      "{primeiro_nome}, obrigado pela visita à {imovel}. Se quiser rever algum ambiente, envio o vídeo e a planta. Fico à disposição para conversarmos sobre as condições.",
  },
  {
    nome: "Proposta em análise",
    canal: "whatsapp",
    etapa: "proposta",
    corpo: "{primeiro_nome}, sua proposta para a {imovel} foi encaminhada ao proprietário. Retorno assim que tiver a resposta.",
  },
  {
    nome: "Novidades do portfólio",
    canal: "whatsapp",
    etapa: "nutricao",
    corpo:
      "Olá, {primeiro_nome}. Aqui é {seu_nome}, da RD Empreendimentos. Temos novidades no portfólio que podem fazer sentido para você. Posso enviar uma seleção?",
  },
  {
    nome: "Tour virtual",
    canal: "whatsapp",
    etapa: null,
    corpo: "{primeiro_nome}, segue o tour virtual da {imovel}, para você percorrer os ambientes com calma: {link_tour}",
  },
  {
    nome: "Ficha do imóvel",
    canal: "email",
    etapa: "qualificado",
    assunto: "{imovel} · ficha técnica",
    corpo:
      "Olá, {primeiro_nome}.\n\nConforme conversamos, seguem as informações da {imovel}, no {condominio}, {bairro}.\n\nValor: {valor}\nCódigo: {codigo}\nTour virtual: {link_tour}\n\nFico à disposição para agendarmos uma visita.\n\n{seu_nome}\nRD Empreendimentos",
  },
  {
    nome: "Confirmação de visita",
    canal: "email",
    etapa: "visita_agendada",
    assunto: "Visita à {imovel} · {data_visita}",
    corpo:
      "Olá, {primeiro_nome}.\n\nConfirmo sua visita à {imovel} em {data_visita}, às {hora_visita}.\n\nNa véspera envio a localização e as orientações de acesso ao condomínio. Se precisar ajustar o horário, basta responder este e-mail.\n\n{seu_nome}\nRD Empreendimentos",
  },
]
