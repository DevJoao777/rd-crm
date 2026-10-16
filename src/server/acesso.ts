import "server-only"
import { and, eq } from "drizzle-orm"
import { getDb } from "@/db/client"
import * as s from "@/db/schema"
import { pode, type UsuarioAtual } from "@/lib/auth"

/*
 * Checagens de acesso usadas pelas ações. Toda mutação confere aqui antes de mexer
 * no banco: a interface esconde botões, mas a regra de verdade é esta.
 */

export type Resultado<T = undefined> = { ok: true; data?: T } | { ok: false; erro: string }
export const falha = (erro: string): Resultado<never> => ({ ok: false, erro })

/** O card, se o usuário pode vê-lo (pré-venda e sócios: todos; corretor: os dele). */
export async function carregarOportunidade(u: UsuarioAtual, id: string) {
  const db = await getDb()
  const [op] = await db.select().from(s.oportunidades).where(eq(s.oportunidades.id, id))
  if (!op) return null
  if (!pode.verTodosLeads(u) && op.corretorId !== u.id) return null
  return op
}

export async function podeVerLead(u: UsuarioAtual, leadId: string) {
  if (pode.verTodosLeads(u)) return true
  const db = await getDb()
  const [op] = await db
    .select({ id: s.oportunidades.id })
    .from(s.oportunidades)
    .where(and(eq(s.oportunidades.leadId, leadId), eq(s.oportunidades.corretorId, u.id)))
  return Boolean(op)
}

/** A visita, se o usuário pode mexer nela (quem vê o card ou quem conduz a visita). */
export async function carregarVisita(u: UsuarioAtual, id: string) {
  const db = await getDb()
  const [v] = await db.select().from(s.visitas).where(eq(s.visitas.id, id))
  if (!v) return null
  const op = await carregarOportunidade(u, v.oportunidadeId)
  if (!op && v.conduzidaPorId !== u.id) return null
  const [card] = op ? [op] : await db.select().from(s.oportunidades).where(eq(s.oportunidades.id, v.oportunidadeId))
  return { visita: v, op: card! }
}
