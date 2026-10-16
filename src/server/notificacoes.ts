import "server-only"
import { and, eq, inArray, isNull } from "drizzle-orm"
import webpush from "web-push"
import { getDb } from "@/db/client"
import * as s from "@/db/schema"
import { dentroDoExpediente, estadoSla } from "@/lib/expediente"
import { primeiroNome } from "@/lib/format"
import { chavesVapid } from "./config"

/*
 * Notificações push (Web Push). Chegam no celular mesmo com o CRM fechado, desde que:
 *   - o site esteja em HTTPS (localhost vale para testes no computador);
 *   - no iPhone, o CRM esteja instalado na tela de início (iOS 16.4+);
 *   - a pessoa tenha ativado as notificações neste aparelho.
 */

export type Push = { titulo: string; corpo: string; url: string; tag?: string }

let configurado = false
async function configurar() {
  if (configurado) return
  const k = await chavesVapid()
  webpush.setVapidDetails(k.assunto, k.publica, k.privada)
  configurado = true
}

/** Envia para todos os aparelhos dos usuários. Inscrições expiradas são removidas. */
export async function enviarPush(usuarioIds: string[], push: Push): Promise<{ enviados: number; falhas: number }> {
  if (!usuarioIds.length) return { enviados: 0, falhas: 0 }
  await configurar()
  const db = await getDb()
  const inscricoes = await db.select().from(s.pushInscricoes).where(inArray(s.pushInscricoes.usuarioId, usuarioIds))
  let enviados = 0
  let falhas = 0
  await Promise.all(
    inscricoes.map(async (i) => {
      try {
        await webpush.sendNotification({ endpoint: i.endpoint, keys: { p256dh: i.p256dh, auth: i.auth } }, JSON.stringify(push), { TTL: 60 * 60 })
        enviados++
      } catch (e) {
        falhas++
        const status = (e as { statusCode?: number }).statusCode
        if (status === 404 || status === 410) await db.delete(s.pushInscricoes).where(eq(s.pushInscricoes.id, i.id))
        else console.error("[push] falha ao enviar:", status ?? e)
      }
    }),
  )
  return { enviados, falhas }
}

/** Pré-venda e sócios: quem atende a fila comum de leads novos. */
async function equipeDeAtendimento(): Promise<string[]> {
  const db = await getDb()
  const rows = await db
    .select({ id: s.usuarios.id })
    .from(s.usuarios)
    .where(and(eq(s.usuarios.ativo, true), inArray(s.usuarios.papel, ["admin", "pre_venda"])))
  return rows.map((r) => r.id)
}

/** Avisa a equipe sobre um lead que acabou de entrar (webhook). Fora do expediente, o aviso deixa isso claro. */
export async function notificarNovoLead(oportunidadeId: string) {
  const db = await getDb()
  const [op] = await db
    .select({ entrouEm: s.oportunidades.entrouEm, lead: s.leads.nome, imovel: s.imoveis.titulo })
    .from(s.oportunidades)
    .innerJoin(s.leads, eq(s.leads.id, s.oportunidades.leadId))
    .leftJoin(s.imoveis, eq(s.imoveis.id, s.oportunidades.imovelId))
    .where(eq(s.oportunidades.id, oportunidadeId))
  if (!op) return
  const fora = !dentroDoExpediente(op.entrouEm)
  await enviarPush(await equipeDeAtendimento(), {
    titulo: fora ? "Lead fora do expediente" : "Novo lead",
    corpo: `${op.lead} · ${op.imovel ?? "imóvel a definir"}${fora ? ". O SLA começa na abertura, mas dá para responder agora." : ". O SLA de 5 minutos já está correndo."}`,
    url: `/oportunidades/${oportunidadeId}`,
    tag: `lead-${oportunidadeId}`,
  })
}

/**
 * Verifica leads novos sem primeiro contato e avisa a equipe quando o SLA estoura.
 * Idempotente: cada lead é avisado uma vez (sla_alertado_em). Chamado a cada minuto
 * pelo agendador local ou por um cron externo (/api/cron/sla).
 */
export async function verificarSla(agora = new Date()): Promise<number> {
  const db = await getDb()
  const candidatos = await db
    .select({ id: s.oportunidades.id, entrouEm: s.oportunidades.entrouEm, lead: s.leads.nome, responsavelId: s.oportunidades.responsavelId })
    .from(s.oportunidades)
    .innerJoin(s.leads, eq(s.leads.id, s.oportunidades.leadId))
    .where(
      and(
        eq(s.oportunidades.etapa, "novo"),
        isNull(s.oportunidades.primeiroContatoEm),
        isNull(s.oportunidades.slaAlertadoEm),
        isNull(s.leads.anonimizadoEm),
      ),
    )
  const estourados = candidatos.filter((c) => estadoSla(c.entrouEm, null, agora).tipo === "estourado")
  if (!estourados.length) return 0
  const equipe = await equipeDeAtendimento()
  for (const c of estourados) {
    await db.update(s.oportunidades).set({ slaAlertadoEm: agora }).where(eq(s.oportunidades.id, c.id))
    await enviarPush(equipe, {
      titulo: "SLA estourado",
      corpo: `${primeiroNome(c.lead)} está há mais de 5 minutos sem primeiro contato.`,
      url: `/oportunidades/${c.id}`,
      tag: `sla-${c.id}`,
    })
  }
  return estourados.length
}
