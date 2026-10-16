"use client"

import { Monitor, Moon, Sun } from "lucide-react"
import { useEffect, useSyncExternalStore } from "react"

type Tema = "sistema" | "claro" | "escuro"
const ORDEM: Tema[] = ["escuro", "claro", "sistema"]
const ROTULO: Record<Tema, string> = { sistema: "Tema do aparelho", escuro: "Tema escuro", claro: "Tema claro" }
const ICONE = { sistema: Monitor, escuro: Moon, claro: Sun }
const EVENTO = "rd-tema"

function ler(): Tema {
  try {
    return (localStorage.getItem("rd-tema") as Tema) || "escuro"
  } catch {
    return "escuro"
  }
}

function aplicar(t: Tema) {
  const escuro = t === "escuro" || (t === "sistema" && matchMedia("(prefers-color-scheme: dark)").matches)
  document.documentElement.classList.toggle("dark", escuro)
}

function assinar(avisar: () => void) {
  window.addEventListener(EVENTO, avisar)
  window.addEventListener("storage", avisar)
  return () => {
    window.removeEventListener(EVENTO, avisar)
    window.removeEventListener("storage", avisar)
  }
}

export function useTema() {
  const tema = useSyncExternalStore(assinar, ler, () => "escuro" as Tema)

  // Acompanha a troca de tema do aparelho quando a preferência é "sistema".
  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)")
    const onChange = () => ler() === "sistema" && aplicar("sistema")
    mq.addEventListener("change", onChange)
    return () => mq.removeEventListener("change", onChange)
  }, [])

  const trocar = (t: Tema) => {
    try {
      localStorage.setItem("rd-tema", t)
    } catch {}
    aplicar(t)
    window.dispatchEvent(new Event(EVENTO))
  }
  const proximo = () => trocar(ORDEM[(ORDEM.indexOf(tema) + 1) % ORDEM.length]!)
  return { tema, trocar, proximo, rotulo: ROTULO[tema], Icone: ICONE[tema] }
}

export function BotaoTema({ className }: { className?: string }) {
  const { proximo, rotulo, Icone } = useTema()
  return (
    <button
      type="button"
      onClick={proximo}
      className={className ?? "flex size-11 items-center justify-center rounded-sm text-ink-3 transition-colors hover:bg-surface-1 hover:text-ink-1 md:size-9"}
      aria-label={`${rotulo}. Trocar tema`}
      title={rotulo}
    >
      <Icone className="size-[18px]" aria-hidden />
    </button>
  )
}
