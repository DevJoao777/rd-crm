"use client"

import { LogOut, Palette } from "lucide-react"
import Link from "next/link"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { PAPEIS } from "@/lib/domain"
import type { Papel } from "@/db/schema"
import { sair } from "@/server/actions"
import { Avatar } from "./primitivos"
import { useTema } from "./tema"

export function UsuarioMenu({ nome, papel, compacto }: { nome: string; papel: Papel; compacto?: boolean }) {
  const { proximo, rotulo, Icone } = useTema()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={
          compacto
            ? "flex size-11 items-center justify-center rounded-full"
            : "flex w-full items-center gap-3 rounded-sm p-2 text-left transition-colors hover:bg-surface-1"
        }
        aria-label="Menu da conta"
      >
        <Avatar nome={nome} tamanho={compacto ? "md" : "md"} />
        {!compacto && (
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-ink-1">{nome}</span>
            <span className="block t-legenda text-ink-3">{PAPEIS[papel]}</span>
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align={compacto ? "end" : "start"} side={compacto ? "bottom" : "top"} className="w-60">
        <DropdownMenuLabel className="t-legenda text-ink-3">{nome}</DropdownMenuLabel>
        <DropdownMenuItem onSelect={(e) => (e.preventDefault(), proximo())}>
          <Icone aria-hidden />
          {rotulo}
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/design">
            <Palette aria-hidden />
            Design system
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => sair()}>
          <LogOut aria-hidden />
          Sair
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
