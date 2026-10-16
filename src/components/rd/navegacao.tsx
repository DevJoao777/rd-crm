"use client"

import { cn } from "cn"
import { Building2, CalendarCheck2, CalendarDays, ChartColumnBig, Columns3, FileUp, HandCoins, Menu, Plus, Settings, Users } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"

export const ITENS_NAV = [
  { href: "/", rotulo: "Hoje", icone: CalendarCheck2, atalho: "1" },
  { href: "/funil", rotulo: "Funil", icone: Columns3, atalho: "2" },
  { href: "/agenda", rotulo: "Agenda", icone: CalendarDays, atalho: "3" },
  { href: "/leads", rotulo: "Leads", icone: Users, atalho: "4" },
  { href: "/imoveis", rotulo: "Imóveis", icone: Building2, atalho: "5" },
  { href: "/propostas", rotulo: "Propostas", icone: HandCoins, atalho: "6" },
  // Painel: sócios e pré-venda (o corretor vê só os próprios leads, o painel não faria sentido)
  { href: "/painel", rotulo: "Painel", icone: ChartColumnBig, atalho: "7", restrito: true },
] as const

const ativo = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href))

/** Barra lateral do desktop. */
export function NavLateral({ painel }: { painel: boolean }) {
  const pathname = usePathname()
  return (
    <nav aria-label="Principal" className="flex flex-col gap-0.5">
      {ITENS_NAV.filter((i) => painel || !("restrito" in i)).map(({ href, rotulo, icone: Icone, atalho }) => {
        const on = ativo(pathname, href)
        return (
          <Link
            key={href}
            href={href}
            aria-current={on ? "page" : undefined}
            className={cn(
              "group relative flex h-11 items-center gap-3 px-3 text-xs tracking-[0.2em] uppercase transition-colors duration-200",
              on ? "text-ink-1" : "text-ink-2 hover:text-ink-1",
            )}
          >
            {on && <span className="absolute inset-y-3 left-0 w-px bg-champanhe" aria-hidden />}
            <Icone className={cn("size-[18px]", on ? "text-champanhe" : "text-ink-3")} aria-hidden />
            <span className={cn(on && "font-semibold")}>{rotulo}</span>
            <kbd className="ml-auto hidden font-sans t-legenda text-ink-3 opacity-0 transition-opacity group-hover:opacity-100 lg:inline">
              g {atalho}
            </kbd>
          </Link>
        )
      })}
    </nav>
  )
}

export function LinkConfiguracoes() {
  const pathname = usePathname()
  const on = pathname.startsWith("/configuracoes")
  return (
    <Link
      href="/configuracoes"
      aria-current={on ? "page" : undefined}
      className={cn("flex h-11 items-center gap-3 px-3 text-xs tracking-[0.2em] uppercase transition-colors", on ? "font-semibold text-ink-1" : "text-ink-3 hover:text-ink-1")}
    >
      <Settings className={cn("size-[18px]", on && "text-champanhe")} aria-hidden />
      Configurações
    </Link>
  )
}

/** Barra inferior do celular: Hoje, Funil, novo lead (ao alcance do polegar), Agenda e Mais. */
export function NavInferior({ podeCriar, painel }: { podeCriar: boolean; painel: boolean }) {
  const pathname = usePathname()
  const [mais, setMais] = useState(false)
  const item = ({ href, rotulo, icone: Icone }: { href: string; rotulo: string; icone: typeof Users }) => {
    const on = ativo(pathname, href)
    return (
      <Link
        key={href}
        href={href}
        aria-current={on ? "page" : undefined}
        className={cn("flex h-14 flex-1 flex-col items-center justify-center gap-1 text-[0.625rem] font-semibold tracking-[0.1em] uppercase", on ? "text-ink-1" : "text-ink-3")}
      >
        <Icone className={cn("size-[22px]", on && "text-champanhe")} aria-hidden />
        {rotulo}
      </Link>
    )
  }
  const extras = [
    ...(painel ? [{ href: "/painel", rotulo: "Painel", descricao: "Conversão, tempo de resposta, custo por lead", icone: ChartColumnBig }] : []),
    { href: "/propostas", rotulo: "Propostas", descricao: "Propostas em aberto e histórico", icone: HandCoins },
    { href: "/leads", rotulo: "Leads", descricao: "Lista e busca de todos os leads", icone: Users },
    { href: "/imoveis", rotulo: "Imóveis", descricao: "Portfólio, fotos e documentos", icone: Building2 },
    ...(podeCriar ? [{ href: "/leads/importar", rotulo: "Importar planilha", descricao: "Trazer leads de Excel ou CSV", icone: FileUp }] : []),
    { href: "/configuracoes", rotulo: "Configurações", descricao: "Notificações, cadências, modelos e integrações", icone: Settings },
  ]
  const maisAtivo = ["/leads", "/imoveis", "/configuracoes", "/propostas", "/painel"].some((p) => pathname.startsWith(p))
  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-[color-mix(in_oklab,var(--bg)_88%,transparent)] pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
    >
      <div className="mx-auto flex max-w-md items-center px-2">
        {item(ITENS_NAV[0])}
        {item(ITENS_NAV[1])}
        {podeCriar ? (
          <Link
            href="/leads/novo"
            aria-label="Novo lead"
            className="mx-1 flex size-12 items-center justify-center border border-champanhe bg-bg text-ink-1 transition-colors active:bg-champanhe active:text-grafite claro:border-grafite claro:bg-grafite claro:text-marfim"
          >
            <Plus className="size-6" aria-hidden />
          </Link>
        ) : (
          <span className="w-2" />
        )}
        {item(ITENS_NAV[2])}
        <Sheet open={mais} onOpenChange={setMais}>
          <SheetTrigger
            className={cn("flex h-14 flex-1 flex-col items-center justify-center gap-1 text-[0.625rem] font-semibold tracking-[0.1em] uppercase", maisAtivo ? "text-ink-1" : "text-ink-3")}
          >
            <Menu className={cn("size-[22px]", maisAtivo && "text-champanhe")} aria-hidden />
            Mais
          </SheetTrigger>
          <SheetContent side="bottom" className="gap-0 border-line bg-surface-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <SheetHeader>
              <SheetTitle className="t-subtitulo">Mais</SheetTitle>
              <SheetDescription className="sr-only">Outras áreas do CRM</SheetDescription>
            </SheetHeader>
            <ul className="px-4">
              {extras.map(({ href, rotulo, descricao, icone: Icone }) => (
                <li key={href}>
                  <Link href={href} onClick={() => setMais(false)} className="flex min-h-14 items-center gap-4 border-b border-line py-2 last:border-b-0">
                    <Icone className="size-5 text-ink-3" aria-hidden />
                    <span>
                      <span className="block text-sm font-semibold text-ink-1">{rotulo}</span>
                      <span className="block t-legenda text-ink-3">{descricao}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </SheetContent>
        </Sheet>
      </div>
    </nav>
  )
}
