"use server"

import { and, eq } from "drizzle-orm"
import { refresh } from "next/cache"
import { z } from "zod"
import { getDb } from "@/db/client"
import * as s from "@/db/schema"
import { exigirUsuario, pode } from "@/lib/auth"
import { falha, type Resultado } from "../acesso"
import { chavesVapid } from "../config"
import { enviarPush } from "../notificacoes"
import { getAlertasNovos } from "../queries"

export async function chavePublicaPush(): Promise<string> {
  await exigirUsuario()
  return (await chavesVapid()).publica
}

const inscricaoSchema = z.object({
  endpoint: z.url(),
  keys: z.object({ p256dh: z.string().min(10), auth: z.string().min(4) }),
  dispositivo: z.string().max(120).optional(),
})

export async function salvarInscricaoPush(input: z.input<typeof inscricaoSchema>): Promise<Resultado> {
  const u = await exigirUsuario()
  const parsed = inscricaoSchema.safeParse(input)
  if (!parsed.success) return falha("Inscrição inválida.")
  const { endpoint, keys, dispositivo } = parsed.data
  const db = await getDb()
  await db
    .insert(s.pushInscricoes)
    .values({ usuarioId: u.id, endpoint, p256dh: keys.p256dh, auth: keys.auth, dispositivo })
    .onConflictDoUpdate({ target: s.pushInscricoes.endpoint, set: { usuarioId: u.id, p256dh: keys.p256dh, auth: keys.auth, dispositivo } })
  refresh()
  return { ok: true }
}

export async function removerInscricaoPush(endpoint: string): Promise<Resultado> {
  const u = await exigirUsuario()
  const db = await getDb()
  await db.delete(s.pushInscricoes).where(and(eq(s.pushInscricoes.endpoint, endpoint), eq(s.pushInscricoes.usuarioId, u.id)))
  refresh()
  return { ok: true }
}

export async function enviarPushTeste(): Promise<Resultado<{ enviados: number }>> {
  const u = await exigirUsuario()
  const r = await enviarPush([u.id], {
    titulo: "Notificações ativas",
    corpo: "É assim que os leads novos e os alertas de SLA vão chegar neste aparelho.",
    url: "/",
    tag: "teste",
  })
  if (!r.enviados) return falha("Nenhum aparelho ativo recebeu. Ative as notificações neste aparelho primeiro.")
  return { ok: true, data: { enviados: r.enviados } }
}

/** Consultado a cada 30 s pelo navegador: leads novos ainda sem primeiro contato. */
export async function consultarAlertas(): Promise<{ novos: { id: string; lead: string; imovel: string | null; entrouEm: string }[] }> {
  const u = await exigirUsuario()
  if (!pode.verTodosLeads(u)) return { novos: [] }
  const novos = await getAlertasNovos()
  return { novos: novos.map((n) => ({ id: n.id, lead: n.lead, imovel: n.imovel, entrouEm: n.entrouEm.toISOString() })) }
}
