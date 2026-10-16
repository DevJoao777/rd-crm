"use client"

import { cn } from "cn"
import { MoonStar, TimerReset } from "lucide-react"
import { useCallback, useSyncExternalStore } from "react"
import { estadoSla } from "@/lib/expediente"
import { cronometro, hora } from "@/lib/format"

/* Relógio compartilhado: um único setInterval por intervalo, para todos os cards da tela. */
type Relogio = { agora: number; ouvintes: Set<() => void>; timer?: ReturnType<typeof setInterval> }
const relogios = new Map<number, Relogio>()

function relogio(ms: number): Relogio {
  let r = relogios.get(ms)
  if (!r) {
    r = { agora: Date.now(), ouvintes: new Set() }
    relogios.set(ms, r)
  }
  return r
}

/** Hora atual que se atualiza a cada `ms`. É null na renderização do servidor (evita divergência de hidratação). */
export function useAgora(ms = 1000): Date | null {
  const assinar = useCallback(
    (avisar: () => void) => {
      const r = relogio(ms)
      r.ouvintes.add(avisar)
      if (!r.timer) {
        r.agora = Date.now()
        r.timer = setInterval(() => {
          r.agora = Date.now()
          r.ouvintes.forEach((f) => f())
        }, ms)
      }
      return () => {
        r.ouvintes.delete(avisar)
        if (!r.ouvintes.size) {
          clearInterval(r.timer)
          r.timer = undefined
        }
      }
    },
    [ms],
  )
  const t = useSyncExternalStore(
    assinar,
    () => relogio(ms).agora,
    () => null,
  )
  return t == null ? null : new Date(t)
}

/** true depois que o componente montou no navegador. */
export function useMontado() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  )
}

/*
 * Cronômetro de SLA de primeiro contato.
 * Neutro (< 3 min) → âmbar (3–5 min) → terracota pulsando (> 5 min).
 * Lead que chegou fora do expediente mostra a lua e a hora em que o SLA começa.
 */
export function CronometroSla({
  entrouEm,
  primeiroContatoEm,
  variante = "chip",
  className,
}: {
  entrouEm: Date | string
  primeiroContatoEm: Date | string | null
  variante?: "chip" | "grande"
  className?: string
}) {
  const agora = useAgora()
  if (!agora) return <span className={cn("inline-block h-5 w-14 rounded-xs bg-surface-1", className)} aria-hidden />
  const e = estadoSla(new Date(entrouEm), primeiroContatoEm ? new Date(primeiroContatoEm) : null, agora)
  if (e.tipo === "respondido") return null

  if (e.tipo === "aguardando_abertura") {
    return (
      <span
        className={cn("inline-flex items-center gap-1 t-legenda font-medium text-fria", variante === "grande" && "t-corpo", className)}
        title="Chegou fora do expediente. O SLA começa na abertura."
      >
        <MoonStar className="size-3.5" aria-hidden />
        SLA às {hora(e.abreEm)}
      </span>
    )
  }

  const cor = e.tipo === "estourado" ? "text-sla" : e.tipo === "atencao" ? "text-atencao" : "text-ink-2"
  return (
    <span
      role="timer"
      aria-label={`Sem primeiro contato há ${cronometro(e.ms)} de expediente`}
      className={cn(
        "inline-flex items-center gap-1 t-valor tabular-nums",
        cor,
        variante === "chip" && "t-legenda",
        variante === "grande" && "text-2xl",
        e.tipo === "estourado" && "animate-pulso-sla",
        className,
      )}
    >
      {e.foraDoExpediente ? <MoonStar className="size-3.5" aria-hidden /> : <TimerReset className="size-3.5" aria-hidden />}
      {cronometro(e.ms)}
    </span>
  )
}
