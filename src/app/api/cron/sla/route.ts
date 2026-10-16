import { NextResponse, type NextRequest } from "next/server"
import { mesmoSegredo } from "@/server/config"
import { verificarSla } from "@/server/notificacoes"

/*
 * GET /api/cron/sla — verifica SLA estourado e envia os alertas.
 * Autorização: "Authorization: Bearer <CRON_SECRET>" (cron da Vercel, pg_cron do Supabase)
 * ou o segredo do agendador local (src/instrumentation.ts), que vive só neste processo.
 */
export async function GET(request: NextRequest) {
  const recebido = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "")
  const local = (globalThis as { __rdSegredoAgendador?: string }).__rdSegredoAgendador
  if (!mesmoSegredo(recebido, process.env.CRON_SECRET) && !mesmoSegredo(recebido, local)) return NextResponse.json({ erro: "Não autorizado." }, { status: 401 })
  const alertados = await verificarSla()
  return NextResponse.json({ ok: true, alertados })
}
