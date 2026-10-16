import "server-only"
import { and, eq } from "drizzle-orm"
import { getDb } from "@/db/client"
import * as s from "@/db/schema"
import type { Origem } from "@/db/schema"
import { normalizarTelefone } from "@/lib/format"
import { identificarImovel, registrarEntradaLead, SISTEMA } from "./dominio"

/*
 * Entrada de leads que chegam de fora (Meta Lead Ads, landing pages, Make/Zapier e o simulador).
 * Cada chegada é registrada em webhook_eventos antes de tudo: dá para auditar, depurar
 * e o mesmo lead do Meta nunca é processado duas vezes (idempotência por fonte + id externo).
 */

export type LeadExterno = {
  fonte: "meta" | "landing_page" | "api" | "simulador"
  externoId?: string | null
  nome: string
  telefone: string
  email?: string | null
  origem: Origem
  campanha?: string | null
  formulario?: string | null
  anuncio?: string | null
  pagina?: string | null
  utm?: Record<string, string>
  mensagem?: string | null
  respostas?: Record<string, string>
  codigoImovel?: string | null
  meta?: { anuncio?: string | null; conjunto?: string | null; campanha?: string | null; formulario?: string | null }
  consentimento?: { texto: string | null; origem: string } | null
  entrouEm?: Date
  payload: Record<string, unknown>
}

export type ResultadoExterno =
  | { status: "processado"; oportunidadeId: string; novo: boolean; imovelIdentificado: boolean }
  | { status: "duplicado"; oportunidadeId?: string }
  | { status: "erro"; erro: string }

const limpar = (v: string | null | undefined) => (v && v.trim() ? v.trim().slice(0, 500) : null)

export async function processarLeadExterno(l: LeadExterno): Promise<ResultadoExterno> {
  const db = await getDb()

  if (l.externoId) {
    const [ja] = await db
      .select({ id: s.webhookEventos.id, oportunidadeId: s.webhookEventos.oportunidadeId })
      .from(s.webhookEventos)
      .where(and(eq(s.webhookEventos.fonte, l.fonte), eq(s.webhookEventos.externoId, l.externoId)))
    if (ja) return { status: "duplicado", oportunidadeId: ja.oportunidadeId ?? undefined }
  }

  const [evento] = await db
    .insert(s.webhookEventos)
    .values({ fonte: l.fonte, externoId: l.externoId ?? null, payload: l.payload })
    .onConflictDoNothing()
    .returning({ id: s.webhookEventos.id })
  if (!evento) return { status: "duplicado" }

  const falhar = async (erro: string): Promise<ResultadoExterno> => {
    await db.update(s.webhookEventos).set({ status: "erro", erro }).where(eq(s.webhookEventos.id, evento.id))
    return { status: "erro", erro }
  }

  const nome = limpar(l.nome)
  if (!nome || nome.length < 2) return falhar("Nome ausente.")
  const telefone = normalizarTelefone(l.telefone ?? "")
  if (!telefone) return falhar(`Telefone inválido: "${l.telefone ?? ""}".`)
  const email = limpar(l.email)?.toLowerCase() ?? null

  const respostas = l.respostas && Object.keys(l.respostas).length ? l.respostas : undefined
  const observacao = [
    l.mensagem ? `Mensagem: “${limpar(l.mensagem)}”` : null,
    respostas ? `Respostas do formulário: ${Object.entries(respostas).map(([k, v]) => `${k}: ${v}`).join("; ")}.` : null,
  ]
    .filter(Boolean)
    .join(" ")

  try {
    const resultado = await db.transaction(async (tx) => {
      const ident = await identificarImovel(tx, {
        codigo: l.codigoImovel,
        textos: [l.mensagem, l.formulario, l.campanha, l.anuncio, l.pagina, ...(respostas ? Object.values(respostas) : [])],
        meta: l.meta,
      })
      const r = await registrarEntradaLead(
        tx,
        {
          nome,
          telefone,
          email,
          origem: l.origem,
          origemDetalhe: {
            fonte: l.fonte,
            campanha: limpar(l.campanha) ?? undefined,
            formulario: limpar(l.formulario) ?? undefined,
            anuncio: limpar(l.anuncio) ?? undefined,
            pagina: limpar(l.pagina) ?? undefined,
            utm: l.utm && Object.keys(l.utm).length ? l.utm : undefined,
            respostas,
          },
          imovelId: ident.imovelId,
          imovelIdentificadoPor: ident.por,
          observacao: observacao || null,
          consentimento: l.consentimento ? { em: l.entrouEm ?? new Date(), texto: l.consentimento.texto, origem: l.consentimento.origem } : null,
          entrouEm: l.entrouEm,
        },
        SISTEMA,
      )
      return { ...r, imovelIdentificado: Boolean(ident.imovelId) }
    })
    await db
      .update(s.webhookEventos)
      .set({ status: resultado.status === "novo" ? "processado" : "conversao", oportunidadeId: resultado.oportunidadeId })
      .where(eq(s.webhookEventos.id, evento.id))
    return {
      status: "processado",
      oportunidadeId: resultado.oportunidadeId,
      novo: resultado.status === "novo" || resultado.reativado,
      imovelIdentificado: resultado.imovelIdentificado,
    }
  } catch (e) {
    console.error("[webhook] erro ao processar lead:", e)
    return falhar("Erro interno ao gravar o lead.")
  }
}

/** Registra uma chegada que não pôde ser processada (ex.: token do Meta ausente). */
export async function registrarEventoComErro(fonte: LeadExterno["fonte"], externoId: string | null, payload: Record<string, unknown>, erro: string) {
  const db = await getDb()
  await db
    .insert(s.webhookEventos)
    .values({ fonte, externoId, payload, status: "erro", erro })
    .onConflictDoUpdate({ target: [s.webhookEventos.fonte, s.webhookEventos.externoId], set: { status: "erro", erro } })
}
