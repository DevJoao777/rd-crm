import { cn } from "cn"

/*
 * Cabeçalho de página no padrão da marca (BRAND.md, seção 6):
 * rótulo Champanhe (caixa alta, tracking 0,45em) → título H1 Montserrat 600 caixa alta → texto.
 * `editorial` troca o H1 por uma frase curta em Cormorant itálico (ex.: a saudação do dia).
 */
export function Cabecalho({
  sobretitulo,
  titulo,
  descricao,
  acoes,
  editorial,
  className,
}: {
  sobretitulo?: React.ReactNode
  titulo: React.ReactNode
  descricao?: React.ReactNode
  acoes?: React.ReactNode
  editorial?: boolean
  className?: string
}) {
  return (
    <header className={cn("flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0">
        {sobretitulo && <p className="t-rotulo mb-3 text-champanhe-ink">{sobretitulo}</p>}
        <h1 className={cn("text-ink-1", editorial ? "t-display" : "t-titulo")}>{titulo}</h1>
        {descricao && <p className="mt-3 max-w-[70ch] t-corpo text-ink-3">{descricao}</p>}
      </div>
      {acoes && <div className="flex shrink-0 flex-wrap items-center gap-3">{acoes}</div>}
    </header>
  )
}

export function Pagina({ children, className, larga }: { children: React.ReactNode; className?: string; larga?: boolean }) {
  return (
    <main className={cn("mx-auto w-full px-4 pt-6 pb-10 md:px-10 md:pt-12", larga ? "max-w-none" : "max-w-[80rem]", className)}>{children}</main>
  )
}
