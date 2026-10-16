import { cn } from "cn"

/*
 * Estados vazios ilustrados: traço fino em champanhe sobre a cor de apoio,
 * uma frase que nomeia o espaço e uma ação sugerida.
 */
const ilustracoes = {
  tarefas: (
    <>
      <rect x="18" y="14" width="44" height="54" rx="2" />
      <path d="M28 30h24M28 40h24M28 50h14" />
      <path d="M54 58l5 5 10-12" className="stroke-champanhe" strokeWidth="1.6" />
    </>
  ),
  funil: (
    <>
      <path d="M12 18h56L46 42v18l-12 6V42Z" />
      <circle cx="40" cy="10" r="3" className="stroke-champanhe" />
    </>
  ),
  imoveis: (
    <>
      <path d="M10 66V34L40 14l30 20v32Z" />
      <path d="M30 66V46h20v20" />
      <path d="M2 66h76" className="stroke-champanhe" />
    </>
  ),
  busca: (
    <>
      <circle cx="34" cy="34" r="18" />
      <path d="M47 47l17 17" className="stroke-champanhe" strokeWidth="1.6" />
    </>
  ),
  historico: (
    <>
      <path d="M20 12v58" />
      <circle cx="20" cy="22" r="4" className="stroke-champanhe" />
      <circle cx="20" cy="42" r="4" />
      <path d="M32 22h34M32 42h26" />
    </>
  ),
}

export function Vazio({
  ilustracao,
  titulo,
  texto,
  acao,
  className,
  compacto,
}: {
  ilustracao: keyof typeof ilustracoes
  titulo: string
  texto?: string
  acao?: React.ReactNode
  className?: string
  compacto?: boolean
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center text-center", compacto ? "gap-2 py-6" : "gap-3 py-12", className)}>
      <svg
        viewBox="0 0 80 80"
        className={cn("text-ink-3", compacto ? "size-12" : "size-20")}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        {ilustracoes[ilustracao]}
      </svg>
      <p className={cn(compacto ? "text-sm font-semibold" : "t-subtitulo", "text-ink-1")}>{titulo}</p>
      {texto && <p className="max-w-xs t-corpo text-ink-3">{texto}</p>}
      {acao && <div className="mt-1">{acao}</div>}
    </div>
  )
}
