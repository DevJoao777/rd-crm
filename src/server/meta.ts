import "server-only"
import { createHmac, timingSafeEqual } from "node:crypto"
import { statusMeta } from "./config"
import type { LeadExterno } from "./entrada"

/*
 * Meta Lead Ads. O webhook do Meta só manda os IDs (leadgen_id, form_id, ad_id...);
 * os dados do lead vêm da Graph API com o token da página.
 * Documentação: developers.facebook.com/docs/marketing-api/guides/lead-ads/retrieving
 */

/** Confere o cabeçalho X-Hub-Signature-256 (HMAC-SHA256 do corpo com o segredo do app). */
export function assinaturaMetaValida(corpo: string, cabecalho: string | null): boolean {
  const segredo = process.env.META_APP_SECRET
  if (!segredo || !cabecalho?.startsWith("sha256=")) return false
  const esperado = createHmac("sha256", segredo).update(corpo, "utf8").digest("hex")
  const recebido = cabecalho.slice("sha256=".length)
  if (recebido.length !== esperado.length) return false
  return timingSafeEqual(Buffer.from(recebido, "hex"), Buffer.from(esperado, "hex"))
}

export type MudancaLeadgen = {
  leadgen_id: string
  form_id?: string
  ad_id?: string
  adgroup_id?: string
  campaign_id?: string
  page_id?: string
  created_time?: number
  /** Só em testes/simulação: o Meta real não manda os campos aqui. */
  field_data?: CampoMeta[]
}
type CampoMeta = { name: string; values: string[] }

/** Extrai as mudanças "leadgen" do corpo do webhook do Meta. */
export function mudancasLeadgen(corpo: unknown): MudancaLeadgen[] {
  const c = corpo as { object?: string; entry?: { changes?: { field?: string; value?: MudancaLeadgen }[] }[] }
  if (c?.object !== "page" || !Array.isArray(c.entry)) return []
  return c.entry.flatMap((e) => (e.changes ?? []).filter((m) => m.field === "leadgen" && m.value?.leadgen_id).map((m) => m.value!))
}

const chaveCampo = (n: string) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_")

/** Transforma o field_data do Meta em nome, telefone, e-mail e as demais respostas. */
export function mapearCamposMeta(campos: CampoMeta[]) {
  const valores = new Map(campos.map((c) => [chaveCampo(c.name), (c.values ?? []).join(", ")]))
  const pegar = (...chaves: string[]) => chaves.map((k) => valores.get(k)).find((v) => v && v.trim()) ?? null
  const nome =
    pegar("full_name", "nome_completo", "nome", "name") ??
    ([pegar("first_name", "primeiro_nome"), pegar("last_name", "sobrenome")].filter(Boolean).join(" ") || null)
  const telefone = pegar("phone_number", "telefone", "celular", "whatsapp", "phone")
  const email = pegar("email", "e_mail")
  const usados = new Set(["full_name", "nome_completo", "nome", "name", "first_name", "primeiro_nome", "last_name", "sobrenome", "phone_number", "telefone", "celular", "whatsapp", "phone", "email", "e_mail"])
  const respostas = Object.fromEntries(campos.filter((c) => !usados.has(chaveCampo(c.name))).map((c) => [c.name, (c.values ?? []).join(", ")]))
  return { nome, telefone, email, respostas }
}

type LeadGraph = {
  id: string
  created_time?: string
  field_data?: CampoMeta[]
  ad_id?: string
  ad_name?: string
  adset_id?: string
  adset_name?: string
  campaign_id?: string
  campaign_name?: string
  form_id?: string
  is_organic?: boolean
}

async function graph<T>(caminho: string, campos: string): Promise<T> {
  const { versaoGraph } = statusMeta()
  const token = process.env.META_PAGE_ACCESS_TOKEN
  const url = `https://graph.facebook.com/${versaoGraph}/${encodeURIComponent(caminho)}?fields=${encodeURIComponent(campos)}&access_token=${encodeURIComponent(token ?? "")}`
  const resp = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) })
  if (!resp.ok) throw new Error(`Graph API respondeu ${resp.status}: ${(await resp.text()).slice(0, 300)}`)
  return (await resp.json()) as T
}

/**
 * Monta o lead a partir de uma mudança do webhook. Busca os dados na Graph API
 * (precisa de META_PAGE_ACCESS_TOKEN); em simulações, usa o field_data enviado junto.
 */
export async function leadDoMeta(m: MudancaLeadgen, payload: Record<string, unknown>): Promise<LeadExterno> {
  let lead: LeadGraph = {
    id: m.leadgen_id,
    field_data: m.field_data,
    ad_id: m.ad_id,
    adset_id: m.adgroup_id,
    campaign_id: m.campaign_id,
    form_id: m.form_id,
    created_time: m.created_time ? new Date(m.created_time * 1000).toISOString() : undefined,
  }
  let nomeFormulario: string | undefined
  if (!m.field_data) {
    if (!process.env.META_PAGE_ACCESS_TOKEN) throw new Error("Defina META_PAGE_ACCESS_TOKEN para buscar os dados do lead na Graph API.")
    lead = await graph<LeadGraph>(m.leadgen_id, "created_time,field_data,ad_id,ad_name,adset_id,adset_name,campaign_id,campaign_name,form_id,is_organic")
    if (lead.form_id) nomeFormulario = (await graph<{ name?: string }>(lead.form_id, "name").catch(() => ({ name: undefined }))).name
  }
  const campos = mapearCamposMeta(lead.field_data ?? [])
  return {
    fonte: "meta",
    externoId: m.leadgen_id,
    nome: campos.nome ?? "",
    telefone: campos.telefone ?? "",
    email: campos.email,
    origem: "meta_form",
    campanha: lead.campaign_name ?? null,
    anuncio: lead.ad_name ?? null,
    formulario: nomeFormulario ?? null,
    respostas: campos.respostas,
    meta: { anuncio: lead.ad_id, conjunto: lead.adset_id, campanha: lead.campaign_id, formulario: lead.form_id ?? m.form_id },
    consentimento: {
      texto:
        process.env.META_TEXTO_CONSENTIMENTO ??
        "Aceite da política de privacidade exibida no formulário instantâneo do Meta.",
      origem: `Formulário instantâneo Meta${lead.form_id ? ` (${lead.form_id})` : ""}`,
    },
    entrouEm: lead.created_time ? new Date(lead.created_time) : undefined,
    payload,
  }
}
