import { Plus } from "lucide-react"
import Link from "next/link"
import { Suspense } from "react"
import { Atalhos } from "@/components/rd/atalhos"
import { Logo } from "@/components/rd/logo"
import { LinkConfiguracoes, NavInferior, NavLateral } from "@/components/rd/navegacao"
import { VigiaLeads } from "@/components/rd/notificacoes"
import { UsuarioMenu } from "@/components/rd/usuario-menu"
import { Button } from "@/components/ui/button"
import { exigirUsuario, pode } from "@/lib/auth"

async function MenuConta({ compacto }: { compacto?: boolean }) {
  const u = await exigirUsuario()
  return <UsuarioMenu nome={u.nome} papel={u.papel} compacto={compacto} />
}

async function BotaoNovoLead() {
  const u = await exigirUsuario()
  if (!pode.criarLeads(u)) return null
  return (
    <Button asChild variant="primary" className="mt-6 w-full justify-start">
      <Link href="/leads/novo">
        <Plus aria-hidden />
        Novo lead
        <kbd className="ml-auto font-sans t-legenda opacity-60">N</kbd>
      </Link>
    </Button>
  )
}

async function Navegacao() {
  const u = await exigirUsuario()
  return <NavLateral painel={pode.verTodosLeads(u)} />
}

async function BarraInferior() {
  const u = await exigirUsuario()
  return (
    <>
      <NavInferior podeCriar={pode.criarLeads(u)} painel={pode.verTodosLeads(u)} />
      {pode.verTodosLeads(u) && <VigiaLeads />}
    </>
  )
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[236px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line px-3 pt-7 pb-4 md:flex">
        <Link href="/" className="mb-12 block px-3" aria-label="Início">
          <Logo variante="simbolo" className="h-10" />
        </Link>
        <Suspense fallback={<div className="h-[310px]" />}>
          <Navegacao />
        </Suspense>
        <Suspense fallback={<div className="mt-6 h-10 bg-surface-1" />}>
          <BotaoNovoLead />
        </Suspense>
        <div className="mt-auto flex flex-col gap-1 border-t border-line pt-3">
          <Suspense fallback={<div className="h-11" />}>
            <LinkConfiguracoes />
          </Suspense>
          <Suspense fallback={<div className="h-12 bg-surface-1" />}>
            <MenuConta />
          </Suspense>
        </div>
      </aside>

      <div className="min-w-0 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-0">
        <div className="flex items-center justify-between px-4 pt-[max(0.75rem,env(safe-area-inset-top))] md:hidden">
          <Link href="/" aria-label="Início" className="flex h-11 items-center">
            <Logo variante="simbolo" className="h-8" />
          </Link>
          <Suspense fallback={<div className="size-11" />}>
            <MenuConta compacto />
          </Suspense>
        </div>
        {children}
      </div>

      <Suspense fallback={null}>
        <BarraInferior />
      </Suspense>
      <Atalhos />
    </div>
  )
}
