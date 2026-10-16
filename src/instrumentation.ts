/*
 * Agendador local: a cada minuto, pede ao próprio servidor a verificação de SLA
 * (/api/cron/sla). Roda só no Node e fora da Vercel; lá, use o Cron da Vercel ou o
 * pg_cron do Supabase chamando a mesma rota com CRON_SECRET.
 * Desligar: RD_AGENDADOR=desligado.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.VERCEL || process.env.RD_AGENDADOR === "desligado") return
  const g = globalThis as { __rdSegredoAgendador?: string; __rdAgendador?: ReturnType<typeof setInterval> }
  if (g.__rdAgendador) return
  g.__rdSegredoAgendador = crypto.randomUUID()
  const porta = process.env.PORT ?? "3000"
  g.__rdAgendador = setInterval(() => {
    fetch(`http://127.0.0.1:${porta}/api/cron/sla`, {
      headers: { authorization: `Bearer ${g.__rdSegredoAgendador}` },
      signal: AbortSignal.timeout(20_000),
    }).catch(() => {
      // Servidor ainda subindo ou reiniciando: tenta de novo no próximo minuto.
    })
  }, 60_000)
}
