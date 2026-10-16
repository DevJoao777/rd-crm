/*
 * Identificação automática do imóvel de interesse a partir de pistas em texto
 * (nome do formulário, campanha, anúncio, mensagem do cliente, URL da página).
 * Função pura: roda no servidor (webhook, importação) e no navegador (cadastro manual).
 *
 * Ordem de confiança:
 *   1. código do imóvel (ex.: SUP-ITA-14) — inequívoco
 *   2. título completo do imóvel
 *   3. nome do condomínio, só se houver um único imóvel à venda nele
 * Sem pista suficiente: null (o lead entra como "imóvel a definir").
 */
export type ImovelChave = { id: string; codigo: string; titulo: string; condominio: string | null; status?: string }
export type Identificacao = { imovel: ImovelChave; por: "codigo" | "texto"; trecho: string }

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

export function detectarImovelNoTexto(pistas: (string | null | undefined)[], imoveis: ImovelChave[]): Identificacao | null {
  const texto = pistas.filter(Boolean).join("\n")
  if (!texto.trim() || imoveis.length === 0) return null
  const disponiveis = imoveis.filter((i) => i.status !== "vendido")

  for (const im of imoveis) {
    const re = new RegExp(`(^|[^A-Za-z0-9])${escapar(im.codigo)}(?=[^A-Za-z0-9]|$)`, "i")
    if (re.test(texto)) return { imovel: im, por: "codigo", trecho: im.codigo }
  }

  const t = semAcento(texto)
  const porTitulo = disponiveis.filter((im) => t.includes(semAcento(im.titulo)))
  if (porTitulo.length === 1) return { imovel: porTitulo[0]!, por: "texto", trecho: porTitulo[0]!.titulo }

  const porCondominio = disponiveis.filter((im) => im.condominio && t.includes(semAcento(im.condominio)))
  if (porCondominio.length === 1) return { imovel: porCondominio[0]!, por: "texto", trecho: porCondominio[0]!.condominio! }

  return null
}

/** Busca um imóvel por código ou título exatos (sem diferenciar maiúsculas e acentos). */
export function acharImovel(valor: string | null | undefined, imoveis: ImovelChave[]): ImovelChave | null {
  if (!valor?.trim()) return null
  const v = semAcento(valor.trim())
  return imoveis.find((i) => semAcento(i.codigo) === v) ?? imoveis.find((i) => semAcento(i.titulo) === v) ?? null
}
