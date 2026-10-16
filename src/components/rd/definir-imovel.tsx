"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { reaisCurto } from "@/lib/format"
import { definirImovel } from "@/server/actions"
import { FotoImovel } from "./primitivos"

type Opcao = { id: string; titulo: string; codigo: string; condominio: string | null; valor: number; capa: string | null }

/** Escolhe o imóvel de um card que entrou como "imóvel a definir" (ou troca o imóvel). */
export function DefinirImovel({ oportunidadeId, imoveis, atualId, gatilho }: { oportunidadeId: string; imoveis: Opcao[]; atualId?: string | null; gatilho?: React.ReactNode }) {
  const [aberto, setAberto] = useState(false)
  const [pendente, iniciar] = useTransition()
  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>{gatilho ?? <Button variant="primary">Definir imóvel</Button>}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{atualId ? "Trocar o imóvel" : "Qual imóvel interessa?"}</DialogTitle>
          <DialogDescription>O card passa a mostrar a foto, o valor e as visitas deste imóvel.</DialogDescription>
        </DialogHeader>
        <ul className="flex flex-col gap-2">
          {imoveis
            .filter((i) => i.id !== atualId)
            .map((im) => (
              <li key={im.id}>
                <button
                  disabled={pendente}
                  onClick={() =>
                    iniciar(async () => {
                      const r = await definirImovel(oportunidadeId, im.id)
                      if (!r.ok) return void toast.error(r.erro)
                      toast.success(`Imóvel definido: ${im.titulo}`)
                      setAberto(false)
                    })
                  }
                  className="flex w-full items-center gap-3 border border-line p-2 text-left transition-colors hover:border-champanhe disabled:opacity-50"
                >
                  <FotoImovel src={im.capa} alt="" className="h-12 w-16 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink-1">{im.titulo}</span>
                    <span className="block truncate t-legenda text-ink-3">
                      {im.codigo} · {im.condominio}
                    </span>
                  </span>
                  <span className="t-legenda t-valor text-ink-2">{reaisCurto(im.valor)}</span>
                </button>
              </li>
            ))}
        </ul>
      </DialogContent>
    </Dialog>
  )
}
