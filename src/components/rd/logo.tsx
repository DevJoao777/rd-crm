import { cn } from "cn"

/* Logo oficial: versão para fundo escuro no tema escuro e para fundo claro no claro. */
export function Logo({ variante = "horizontal", className }: { variante?: "horizontal" | "vertical" | "simbolo"; className?: string }) {
  if (variante === "simbolo") {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- SVG estático da marca
      <img src="/marca/rd-simbolo-pedra.svg" alt="RD Empreendimentos" className={cn("h-8 w-auto", className)} />
    )
  }
  const base = `/marca/rd-logo-${variante}`
  return (
    <span className={cn("inline-flex", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG estático da marca */}
      <img src={`${base}-fundo-escuro.svg`} alt="RD Empreendimentos" className="hidden h-full w-auto dark:block" />
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG estático da marca */}
      <img src={`${base}-fundo-claro.svg`} alt="RD Empreendimentos" className="block h-full w-auto dark:hidden" />
    </span>
  )
}
