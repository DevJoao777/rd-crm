"use client"

import { cn } from "cn"
import Link from "next/link"
import { usePathname } from "next/navigation"

const ABAS = [
  { href: "/configuracoes/notificacoes", rotulo: "Notificações", curto: "Notificações", admin: false },
  { href: "/configuracoes/cadencias", rotulo: "Cadências", curto: "Cadências", admin: true },
  { href: "/configuracoes/modelos", rotulo: "Modelos de mensagem", curto: "Modelos", admin: true },
  { href: "/configuracoes/integracoes", rotulo: "Integrações", curto: "Integrações", admin: true },
]

/* No celular as quatro seções viram uma grade 2×2: numa faixa rolável, "Integrações" ficava escondida. */
export function AbasConfiguracoes({ admin }: { admin: boolean }) {
  const pathname = usePathname()
  const abas = ABAS.filter((a) => admin || !a.admin)
  if (abas.length < 2) return null
  return (
    <nav aria-label="Seções de configuração" className="mt-8 grid grid-cols-2 gap-2 sm:flex sm:gap-1 sm:border-b sm:border-line">
      {abas.map((a) => {
        const on = pathname.startsWith(a.href)
        return (
          <Link
            key={a.href}
            href={a.href}
            aria-current={on ? "page" : undefined}
            className={cn(
              "relative flex h-11 items-center justify-center border px-3 t-secao transition-colors sm:shrink-0 sm:border-0",
              on
                ? "border-champanhe font-semibold text-ink-1 sm:after:absolute sm:after:inset-x-3 sm:after:-bottom-px sm:after:h-px sm:after:bg-champanhe"
                : "border-line text-ink-3 hover:text-ink-1",
            )}
          >
            <span className="sm:hidden">{a.curto}</span>
            <span className="hidden sm:inline">{a.rotulo}</span>
          </Link>
        )
      })}
    </nav>
  )
}
