import { TZDate } from "@date-fns/tz"
import type { Etapa } from "@/db/schema"
import { ETAPAS_FUNIL } from "./domain"
import { TZ } from "./expediente"

/*
 * Cálculos do dashboard, sem banco: período, mediana e conversão entre etapas.
 * Os períodos são sempre meses inteiros, porque o investimento em mídia é lançado por mês.
 */

export type Periodo = "mes" | "mes_anterior" | "trimestre" | "ano"
export const PERIODOS: Record<Periodo, string> = {
  mes: "Este mês",
  mes_anterior: "Mês passado",
  trimestre: "Últimos 3 meses",
  ano: "Este ano",
}
export const periodoValido = (p: string | undefined | null): p is Periodo => Boolean(p && p in PERIODOS)

const mesIso = (d: TZDate) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`

/** Início (inclusivo) e fim (exclusivo) do período em Cuiabá, o período anterior de mesmo tamanho e os meses cobertos. */
export function intervaloPeriodo(p: Periodo, agora = new Date()) {
  const z = new TZDate(agora.getTime(), TZ)
  const y = z.getFullYear()
  const m = z.getMonth()
  const [de, ate] = p === "mes" ? [m, m + 1] : p === "mes_anterior" ? [m - 1, m] : p === "trimestre" ? [m - 2, m + 1] : [0, 12]
  const dia1 = (mes: number) => new TZDate(y, mes, 1, 0, 0, 0, TZ)
  const meses: string[] = []
  for (let i = de; i < ate; i++) meses.push(mesIso(dia1(i)))
  return {
    inicio: new Date(dia1(de).getTime()),
    fim: new Date(dia1(ate).getTime()),
    anterior: { inicio: new Date(dia1(de - (ate - de)).getTime()), fim: new Date(dia1(de).getTime()) },
    meses,
  }
}

export function mediana(valores: number[]): number | null {
  if (!valores.length) return null
  const v = [...valores].sort((a, b) => a - b)
  const meio = Math.floor(v.length / 2)
  return v.length % 2 ? v[meio]! : (v[meio - 1]! + v[meio]!) / 2
}

/**
 * Quantos cards chegaram a cada etapa do caminho do funil (Novo → … → Ganho).
 * Chegar a uma etapa conta também todas as anteriores: um card que pulou de
 * "Qualificado" para "Proposta" passou pelas visitas para efeito de conversão.
 * Nutrição e Perdido não são degraus: o card fica na etapa mais alta que alcançou.
 */
export function alcancePorEtapa(caminhos: Etapa[][]): { etapa: Etapa; chegaram: number }[] {
  const chegaram = ETAPAS_FUNIL.map(() => 0)
  for (const caminho of caminhos) {
    const maior = Math.max(0, ...caminho.map((e) => ETAPAS_FUNIL.indexOf(e)))
    for (let i = 0; i <= maior; i++) chegaram[i]!++
  }
  return ETAPAS_FUNIL.map((etapa, i) => ({ etapa, chegaram: chegaram[i]! }))
}
