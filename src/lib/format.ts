import { TZDate } from "@date-fns/tz"
import { differenceInCalendarDays, format, formatDistanceStrict } from "date-fns"
import { ptBR } from "date-fns/locale"
import { parsePhoneNumberFromString } from "libphonenumber-js"
import { TZ } from "./expediente"

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 })

/** R$ 2.800.000 */
export const reais = (v: number | null | undefined) => (v == null ? "—" : brl.format(v))

/** R$ 2,8 mi · R$ 950 mil — para cards e somas de coluna. */
export function reaisCurto(v: number | null | undefined): string {
  if (v == null) return "—"
  if (v >= 1_000_000) {
    const mi = v / 1_000_000
    return `R$ ${mi.toLocaleString("pt-BR", { maximumFractionDigits: mi >= 10 ? 1 : 2, minimumFractionDigits: 0 })} mi`
  }
  if (v >= 1_000) return `R$ ${Math.round(v / 1_000).toLocaleString("pt-BR")} mil`
  return brl.format(v)
}

const z = (d: Date | string | number) => new TZDate(new Date(d), TZ)

export const dataHora = (d: Date | string) => format(z(d), "dd/MM 'às' HH:mm", { locale: ptBR })
export const dataCurta = (d: Date | string) => format(z(d), "dd MMM", { locale: ptBR })
export const hora = (d: Date | string) => format(z(d), "HH:mm")
export const dataLonga = (d: Date | string) => format(z(d), "EEEE, d 'de' MMMM", { locale: ptBR })

/** "Hoje 16:00", "Amanhã 09:30", "Ontem 14:10", "qui 12/10 10:00" */
export function quando(d: Date | string, agora: Date = new Date()): string {
  const diff = differenceInCalendarDays(z(d), z(agora))
  if (diff === 0) return `Hoje ${hora(d)}`
  if (diff === 1) return `Amanhã ${hora(d)}`
  if (diff === -1) return `Ontem ${hora(d)}`
  return format(z(d), "EEE dd/MM HH:mm", { locale: ptBR })
}

/** "3 dias", "5 horas", "12 min" */
export const duracao = (desde: Date | string, agora: Date = new Date()) =>
  formatDistanceStrict(new Date(desde), agora, { locale: ptBR })

/** Duração compacta: "3d", "5h", "12min" */
export function duracaoCurta(desde: Date | string, agora: Date = new Date()): string {
  const min = Math.max(0, Math.floor((agora.getTime() - new Date(desde).getTime()) / 60000))
  if (min < 60) return `${min}min`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h}h`
  return `${Math.floor(h / 24)}d`
}

/** mm:ss até 1h; depois "1h 05min" */
export function cronometro(ms: number): string {
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = s % 60
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}min`
  return `${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}`
}

/** Normaliza para E.164 (padrão Brasil). Retorna null se inválido. */
export function normalizarTelefone(raw: string): string | null {
  const p = parsePhoneNumberFromString(raw, "BR")
  return p?.isValid() ? p.number : null
}

/** +5565999990000 → (65) 99999-0000 */
export function telefoneLegivel(e164: string): string {
  const p = parsePhoneNumberFromString(e164)
  return p ? p.formatNational() : e164
}

export const iniciais = (nome: string) =>
  nome
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("")

export const primeiroNome = (nome: string) => nome.split(/\s+/)[0] ?? nome

/**
 * Número digitado no padrão brasileiro (2.800.000 · 412,5) ou com ponto decimal (412.5).
 * Ponto só é milhar quando separa grupos de 3 dígitos: "5.5" é cinco e meio, não 55.
 */
export function lerNumero(v: unknown): number | undefined {
  let s = String(v ?? "").replace(/[^\d.,-]/g, "")
  if (!s) return undefined
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".")
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "")
  return Number(s)
}

/** Valor salvo exibido no campo do jeito que se digita no Brasil (412,5). */
export const numeroCampo = (v: number | null | undefined) => (v == null ? "" : String(v).replace(".", ","))
