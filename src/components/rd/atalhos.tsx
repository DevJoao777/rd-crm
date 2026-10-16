"use client"

import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { ITENS_NAV } from "./navegacao"

/*
 * Atalhos de teclado (desktop):
 *   g 1…5  ir para Hoje, Funil, Agenda, Leads, Imóveis
 *   n      novo lead
 *   /      focar a busca da página (elemento com data-busca)
 */
export function Atalhos() {
  const router = useRouter()
  useEffect(() => {
    let g = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const onKey = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement
      if (e.metaKey || e.ctrlKey || e.altKey || alvo.closest("input, textarea, select, [contenteditable=true], [role=dialog]")) return
      if (g) {
        const item = ITENS_NAV.find((i) => i.atalho === e.key)
        g = false
        if (item) {
          e.preventDefault()
          router.push(item.href)
        }
        return
      }
      if (e.key === "g") {
        g = true
        clearTimeout(timer)
        timer = setTimeout(() => (g = false), 1200)
      } else if (e.key === "n") {
        e.preventDefault()
        router.push("/leads/novo")
      } else if (e.key === "/") {
        const busca = document.querySelector<HTMLInputElement>("[data-busca]")
        if (busca) {
          e.preventDefault()
          busca.focus()
        }
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [router])
  return null
}
