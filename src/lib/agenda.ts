import { TZDate } from "@date-fns/tz"
import { format } from "date-fns"
import { ptBR } from "date-fns/locale"
import { TZ } from "./expediente"

/* Calendário da agenda de visitas, sempre no fuso de Cuiabá. Semana começa na segunda. */

export type Visao = "dia" | "semana" | "mes"
export const VISOES: Record<Visao, string> = { dia: "Dia", semana: "Semana", mes: "Mês" }

const deIso = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number)
  return new TZDate(y!, m! - 1, d!, 0, 0, 0, TZ)
}
const paraIso = (d: TZDate) => format(d, "yyyy-MM-dd")
const somarDias = (d: TZDate, n: number) => {
  const c = new TZDate(d.getTime(), TZ)
  c.setDate(c.getDate() + n)
  return c
}
const segunda = (d: TZDate) => somarDias(d, -((d.getDay() + 6) % 7))

export function hojeIso(agora = new Date()) {
  return paraIso(new TZDate(agora.getTime(), TZ))
}

export function dataValida(iso: string | undefined | null): iso is string {
  return Boolean(iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(deIso(iso).getTime()))
}

/** Intervalo [inicio, fim) consultado e os dias exibidos (yyyy-MM-dd). */
export function intervalo(visao: Visao, iso: string): { inicio: Date; fim: Date; dias: string[] } {
  const d = deIso(iso)
  let primeiro: TZDate
  let total: number
  if (visao === "dia") {
    primeiro = d
    total = 1
  } else if (visao === "semana") {
    primeiro = segunda(d)
    total = 7
  } else {
    primeiro = segunda(new TZDate(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, TZ))
    total = 42
  }
  const dias = Array.from({ length: total }, (_, i) => paraIso(somarDias(primeiro, i)))
  return { inicio: new Date(primeiro.getTime()), fim: new Date(somarDias(primeiro, total).getTime()), dias }
}

/** Data de referência do período anterior/seguinte. */
export function navegar(visao: Visao, iso: string, passo: -1 | 1): string {
  const d = deIso(iso)
  if (visao === "dia") return paraIso(somarDias(d, passo))
  if (visao === "semana") return paraIso(somarDias(d, 7 * passo))
  return paraIso(new TZDate(d.getFullYear(), d.getMonth() + passo, 1, 0, 0, 0, TZ))
}

export function rotuloPeriodo(visao: Visao, iso: string): string {
  const d = deIso(iso)
  if (visao === "dia") return format(d, "EEEE, d 'de' MMMM", { locale: ptBR })
  if (visao === "mes") return format(d, "MMMM 'de' yyyy", { locale: ptBR })
  const ini = segunda(d)
  const fim = somarDias(ini, 6)
  return ini.getMonth() === fim.getMonth()
    ? `${format(ini, "d")} a ${format(fim, "d 'de' MMMM", { locale: ptBR })}`
    : `${format(ini, "d 'de' MMM", { locale: ptBR })} a ${format(fim, "d 'de' MMM", { locale: ptBR })}`
}

export function diaDaSemana(iso: string, curto = true) {
  return format(deIso(iso), curto ? "EEE" : "EEEE", { locale: ptBR }).replace(".", "")
}
/** "seg", "ter"… para colunas estreitas (o "EEE" do date-fns em pt-BR devolve "segunda"). */
const SIGLAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"]
export const siglaDoDia = (iso: string) => SIGLAS[deIso(iso).getDay()]!
export const numeroDoDia = (iso: string) => Number(iso.slice(8, 10))
export const mesDoIso = (iso: string) => Number(iso.slice(5, 7))

/** yyyy-MM-dd e minutos desde 0h de uma data, em Cuiabá. */
export function posicao(d: Date | string) {
  const z = new TZDate(new Date(d).getTime(), TZ)
  return { dia: paraIso(z), minutos: z.getHours() * 60 + z.getMinutes() }
}
