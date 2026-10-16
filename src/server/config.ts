import "server-only"
import { createHash, randomBytes, timingSafeEqual } from "node:crypto"
import { eq } from "drizzle-orm"
import { getDb } from "@/db/client"
import { configuracoes } from "@/db/schema"

/*
 * Configurações que o sistema gera sozinho quando não vêm do ambiente
 * (útil no desenvolvimento local). Variável de ambiente sempre vence.
 */

/** Compara segredos em tempo constante: o tempo de resposta não revela quantos caracteres acertaram. */
export function mesmoSegredo(recebido: string | null | undefined, esperado: string | null | undefined): boolean {
  if (!recebido || !esperado) return false
  const resumo = (t: string) => createHash("sha256").update(t).digest()
  return timingSafeEqual(resumo(recebido), resumo(esperado))
}

async function lerOuGerar(chave: string, gerar: () => string): Promise<string> {
  const db = await getDb()
  const [atual] = await db.select().from(configuracoes).where(eq(configuracoes.chave, chave))
  if (atual) return atual.valor
  const valor = gerar()
  await db.insert(configuracoes).values({ chave, valor }).onConflictDoNothing()
  const [gravado] = await db.select().from(configuracoes).where(eq(configuracoes.chave, chave))
  return gravado!.valor
}

/** Token que landing pages, Make ou Zapier enviam ao webhook genérico. */
export async function tokenWebhook(): Promise<{ valor: string; doAmbiente: boolean }> {
  if (process.env.WEBHOOK_TOKEN) return { valor: process.env.WEBHOOK_TOKEN, doAmbiente: true }
  return { valor: await lerOuGerar("webhook_token", () => randomBytes(24).toString("base64url")), doAmbiente: false }
}

export async function regenerarTokenWebhook(): Promise<string> {
  const db = await getDb()
  const valor = randomBytes(24).toString("base64url")
  await db
    .insert(configuracoes)
    .values({ chave: "webhook_token", valor })
    .onConflictDoUpdate({ target: configuracoes.chave, set: { valor, atualizadoEm: new Date() } })
  return valor
}

/** Token de verificação que o Meta envia ao assinar o webhook (hub.verify_token). */
export async function tokenVerificacaoMeta(): Promise<string> {
  if (process.env.META_VERIFY_TOKEN) return process.env.META_VERIFY_TOKEN
  return lerOuGerar("meta_verify_token", () => `rd-${randomBytes(12).toString("hex")}`)
}

/** Chaves VAPID das notificações push. Geradas uma vez e guardadas, se não vierem do ambiente. */
export async function chavesVapid(): Promise<{ publica: string; privada: string; assunto: string }> {
  // Contato do remetente exigido pelos serviços de push. Em produção, defina VAPID_SUBJECT com um e-mail real da RD.
  const assunto = process.env.VAPID_SUBJECT ?? "mailto:admin@example.com"
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    return { publica: process.env.VAPID_PUBLIC_KEY, privada: process.env.VAPID_PRIVATE_KEY, assunto }
  }
  const webpush = (await import("web-push")).default
  const par = JSON.parse(
    await lerOuGerar("vapid", () => {
      const k = webpush.generateVAPIDKeys()
      return JSON.stringify({ publica: k.publicKey, privada: k.privateKey })
    }),
  ) as { publica: string; privada: string }
  return { ...par, assunto }
}

/** Situação da integração com o Meta (sem expor segredos). */
export function statusMeta() {
  return {
    segredoApp: Boolean(process.env.META_APP_SECRET),
    tokenPagina: Boolean(process.env.META_PAGE_ACCESS_TOKEN),
    versaoGraph: process.env.META_GRAPH_VERSION ?? "v23.0",
  }
}
