import { cn } from "cn"
import { Flame, Snowflake, Thermometer } from "lucide-react"
import type { Etapa, Temperatura } from "@/db/schema"
import { nomeEtapa, TEMPERATURAS } from "@/lib/domain"
import { iniciais, reais, reaisCurto } from "@/lib/format"
import { Badge } from "@/components/ui/badge"

/* ─── Avatar com iniciais ─────────────────────────────────────────────
 * Quadrado (cantos retos), Carvão com borda fina e iniciais em Névoa. Sem cor:
 * a identidade da pessoa vem das iniciais, não de um tom inventado. */
const COR_TEMP = { quente: "text-quente", morna: "text-morna", fria: "text-fria" } as const
export function Avatar({ nome, tamanho = "md", className }: { nome: string; tamanho?: "sm" | "md" | "lg"; className?: string }) {
  return (
    <span
      title={nome}
      aria-label={nome}
      className={cn(
        "inline-flex shrink-0 items-center justify-center border border-line-strong bg-surface-2 font-semibold tracking-[0.08em] text-ink-2",
        tamanho === "sm" && "size-6 text-[0.625rem]",
        tamanho === "md" && "size-8 text-[0.6875rem]",
        tamanho === "lg" && "size-11 text-sm",
        className,
      )}
    >
      {iniciais(nome)}
    </span>
  )
}

/* ─── Temperatura do lead ─────────────────────────────────────────── */
const tempIcone = { quente: Flame, morna: Thermometer, fria: Snowflake }
export function TemperaturaTag({ t, compacto }: { t: Temperatura | null; compacto?: boolean }) {
  if (!t) return compacto ? null : <Badge variant="neutro">Sem temperatura</Badge>
  const Icone = tempIcone[t]
  if (compacto)
    return (
      <span className={cn("inline-flex items-center gap-1 t-secao", COR_TEMP[t])} title={`Lead ${TEMPERATURAS[t].toLowerCase()}`}>
        <Icone className="size-3.5" aria-hidden />
        {TEMPERATURAS[t]}
      </span>
    )
  return (
    <Badge variant={t}>
      <Icone aria-hidden />
      {TEMPERATURAS[t]}
    </Badge>
  )
}

/* ─── Etapa ───────────────────────────────────────────────────────── */
export function EtapaTag({ etapa }: { etapa: Etapa }) {
  const v = etapa === "ganho" ? "ganho" : etapa === "perdido" ? "perdido" : etapa === "nutricao" ? "neutro" : "marca"
  return <Badge variant={v}>{nomeEtapa(etapa)}</Badge>
}

/* ─── Valores ─────────────────────────────────────────────────────── */
export function Valor({ v, curto, className }: { v: number | null | undefined; curto?: boolean; className?: string }) {
  return <span className={cn("t-valor whitespace-nowrap", className)}>{curto ? reaisCurto(v) : reais(v)}</span>
}

/* ─── Foto do imóvel com fallback ─────────────────────────────────── */
export function FotoImovel({ src, alt, className }: { src: string | null | undefined; alt: string; className?: string }) {
  return (
    <div className={cn("relative overflow-hidden bg-surface-1", className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- imagens locais/SVG; no Supabase vira next/image com loader
        <img src={src} alt={alt} className="absolute inset-0 size-full object-cover saturate-[0.8]" loading="lazy" decoding="async" />
      ) : (
        <svg viewBox="0 0 40 40" className="absolute inset-0 m-auto size-1/2 text-ink-3/50" aria-hidden>
          <path d="M6 34V17L20 7l14 10v17H6Z M15 34V23h10v11" fill="none" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      )}
    </div>
  )
}

/* ─── Cabeçalho de seção ──────────────────────────────────────────── */
export function Secao({
  titulo,
  contagem,
  acao,
  className,
  children,
}: {
  titulo: string
  contagem?: number
  acao?: React.ReactNode
  className?: string
  children: React.ReactNode
}) {
  return (
    <section className={cn("flex flex-col gap-3", className)}>
      <header className="flex min-h-8 items-center justify-between gap-3 border-b border-line pb-2.5">
        <h2 className="t-rotulo flex items-center gap-3 text-champanhe-ink">
          {titulo}
          {contagem != null && <span className="font-semibold tracking-normal text-ink-2 tabular-nums">{contagem}</span>}
        </h2>
        {acao}
      </header>
      {children}
    </section>
  )
}
