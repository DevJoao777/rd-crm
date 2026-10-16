"use client"

import { Printer } from "lucide-react"
import { Button } from "@/components/ui/button"

/** Abre a impressão do navegador; lá se escolhe "Salvar como PDF". */
export function BotaoImprimir() {
  return (
    <Button variant="primary" onClick={() => window.print()}>
      <Printer aria-hidden /> Imprimir ou salvar PDF
    </Button>
  )
}
