import { TZDate } from "@date-fns/tz"

/**
 * Regras de expediente e SLA da RD.
 * Expediente: segunda a sexta, 8h às 18h, fuso America/Cuiaba.
 * SLA de primeiro contato: 5 minutos de expediente.
 * Lead que entra fora do expediente: o cronômetro de SLA começa na abertura
 * seguinte, mas o lead é sinalizado como "fora do expediente" (gera notificação
 * na Fase 2).
 */
export const TZ = "America/Cuiaba"
export const EXPEDIENTE = { inicioHora: 8, fimHora: 18, dias: [1, 2, 3, 4, 5] }
export const SLA_MINUTOS = 5
export const SLA_ATENCAO_MINUTOS = 3

const emCuiaba = (d: Date | number) => new TZDate(new Date(d).getTime(), TZ)

export function dentroDoExpediente(d: Date | number): boolean {
  const z = emCuiaba(d)
  return EXPEDIENTE.dias.includes(z.getDay()) && z.getHours() >= EXPEDIENTE.inicioHora && z.getHours() < EXPEDIENTE.fimHora
}

/** Próximo instante em que o expediente está aberto (o próprio `d` se já estiver). */
export function proximaAbertura(d: Date | number): Date {
  if (dentroDoExpediente(d)) return new Date(d)
  const z = emCuiaba(d)
  const cand = new TZDate(z.getFullYear(), z.getMonth(), z.getDate(), EXPEDIENTE.inicioHora, 0, 0, TZ)
  if (z.getHours() >= EXPEDIENTE.inicioHora) cand.setDate(cand.getDate() + 1)
  while (!EXPEDIENTE.dias.includes(cand.getDay())) cand.setDate(cand.getDate() + 1)
  return new Date(cand.getTime())
}

/** Milissegundos de expediente entre `inicio` e `fim`. */
export function msDeExpediente(inicio: Date | number, fim: Date | number): number {
  let total = 0
  let cursor = proximaAbertura(inicio).getTime()
  const end = new Date(fim).getTime()
  while (cursor < end) {
    const z = emCuiaba(cursor)
    const fechamento = new TZDate(z.getFullYear(), z.getMonth(), z.getDate(), EXPEDIENTE.fimHora, 0, 0, TZ).getTime()
    total += Math.min(end, fechamento) - cursor
    if (end <= fechamento) break
    cursor = proximaAbertura(fechamento).getTime()
  }
  return Math.max(0, total)
}

export type SlaEstado =
  | { tipo: "respondido"; ms: number }
  | { tipo: "aguardando_abertura"; abreEm: Date }
  | { tipo: "ok" | "atencao" | "estourado"; ms: number; foraDoExpediente: boolean }

export function estadoSla(entrouEm: Date, primeiroContatoEm: Date | null, agora: Date = new Date()): SlaEstado {
  if (primeiroContatoEm) return { tipo: "respondido", ms: msDeExpediente(entrouEm, primeiroContatoEm) }
  const foraDoExpediente = !dentroDoExpediente(entrouEm)
  if (!dentroDoExpediente(agora) && msDeExpediente(entrouEm, agora) === 0) {
    return { tipo: "aguardando_abertura", abreEm: proximaAbertura(agora) }
  }
  const ms = msDeExpediente(entrouEm, agora)
  const min = ms / 60000
  const tipo = min >= SLA_MINUTOS ? "estourado" : min >= SLA_ATENCAO_MINUTOS ? "atencao" : "ok"
  return { tipo, ms, foraDoExpediente }
}

/* ─── Datas em Cuiabá ────────────────────────────────────────────────── */

const ehDiaUtil = (d: TZDate) => EXPEDIENTE.dias.includes(d.getDay())

/** Data/hora de Cuiabá a partir de "2026-10-14" e "16:30". */
export function dataHoraCuiaba(data: string, hora: string): Date {
  const [y, m, d] = data.split("-").map(Number)
  const [hh, mm] = hora.split(":").map(Number)
  return new Date(new TZDate(y!, m! - 1, d!, hh!, mm!, 0, TZ).getTime())
}

/** "2026-10-14" do dia em Cuiabá. */
export function diaIso(d: Date | number): string {
  const z = emCuiaba(d)
  return `${z.getFullYear()}-${String(z.getMonth() + 1).padStart(2, "0")}-${String(z.getDate()).padStart(2, "0")}`
}

/**
 * Vencimento de uma tarefa de cadência: `dias` dias úteis depois de `base`, às `hora`h (Cuiabá).
 * Com 0 dias, é o mesmo dia; se o horário já passou, vira daqui a 1 hora.
 * Fim de semana nunca é vencimento: pula para a segunda.
 */
export function adicionarDiasUteis(base: Date, dias: number, hora: number): Date {
  const z = emCuiaba(base)
  const alvo = new TZDate(z.getFullYear(), z.getMonth(), z.getDate(), hora, 0, 0, TZ)
  let restantes = dias
  while (restantes > 0) {
    alvo.setDate(alvo.getDate() + 1)
    if (ehDiaUtil(alvo)) restantes--
  }
  while (!ehDiaUtil(alvo)) alvo.setDate(alvo.getDate() + 1)
  const resultado = new Date(alvo.getTime())
  if (resultado.getTime() <= base.getTime()) return new Date(base.getTime() + 60 * 60_000)
  return resultado
}

/** Dia útil anterior a `d`, às `hora`h (para "confirmar na véspera"). */
export function diaUtilAnterior(d: Date, hora: number): Date {
  const z = emCuiaba(d)
  const alvo = new TZDate(z.getFullYear(), z.getMonth(), z.getDate(), hora, 0, 0, TZ)
  alvo.setDate(alvo.getDate() - 1)
  while (!ehDiaUtil(alvo)) alvo.setDate(alvo.getDate() - 1)
  return new Date(alvo.getTime())
}

/** Lê datas de planilha: "14/10/2026", "14/10/2026 09:30", "2026-10-14", "2026-10-14 09:30" (horário de Cuiabá). */
export function interpretarData(texto: string | null | undefined): Date | null {
  const t = texto?.trim()
  if (!t) return null
  const br = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:[ T](\d{1,2}):(\d{2}))?/)
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/)
  let partes: [number, number, number, number, number] | null = null
  if (br) partes = [Number(br[3]!.length === 2 ? `20${br[3]}` : br[3]), Number(br[2]), Number(br[1]), Number(br[4] ?? 9), Number(br[5] ?? 0)]
  else if (iso) partes = [Number(iso[1]), Number(iso[2]), Number(iso[3]), Number(iso[4] ?? 9), Number(iso[5] ?? 0)]
  if (!partes) return null
  const [ano, mes, dia, hh, mm] = partes
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31 || hh > 23 || mm > 59) return null
  const z = new TZDate(ano, mes - 1, dia, hh, mm, 0, TZ)
  // 31/02 não pode virar 03/03 em silêncio: data que "transborda" o mês é inválida.
  if (Number.isNaN(z.getTime()) || z.getMonth() !== mes - 1 || z.getDate() !== dia) return null
  return new Date(z.getTime())
}
