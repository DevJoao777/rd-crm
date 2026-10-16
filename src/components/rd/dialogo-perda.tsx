"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

/* Marcar como perdido exige motivo (base do relatório de motivos de perda). */
export function DialogoPerda({
  aberto,
  nome,
  motivos,
  onConfirmar,
  onCancelar,
}: {
  aberto: boolean
  nome?: string
  motivos: { id: string; nome: string }[]
  onConfirmar: (motivo: string) => void
  onCancelar: () => void
}) {
  const [motivo, setMotivo] = useState<string | null>(null)
  const [detalhe, setDetalhe] = useState("")
  const [erro, setErro] = useState(false)

  const fechar = () => {
    setMotivo(null)
    setDetalhe("")
    setErro(false)
    onCancelar()
  }

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && fechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Marcar como perdido</DialogTitle>
          <DialogDescription>{nome ? `Por que ${nome} saiu do funil?` : "Por que o lead saiu do funil?"} O motivo é obrigatório.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2" role="radiogroup" aria-label="Motivo da perda">
          {motivos.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={motivo === m.nome}
              onClick={() => (setMotivo(m.nome), setErro(false))}
              className="flex min-h-11 items-center gap-3 rounded-sm border border-line px-3 text-left text-sm text-ink-1 transition-colors hover:border-line-strong aria-checked:border-champanhe aria-checked:bg-champanhe-soft"
            >
              <span className={`flex size-4 shrink-0 items-center justify-center border ${motivo === m.nome ? "border-champanhe" : "border-ink-3"}`}>
                {motivo === m.nome && <span className="size-2 bg-champanhe" />}
              </span>
              {m.nome}
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="perda-detalhe">Detalhe (opcional)</Label>
          <Textarea id="perda-detalhe" value={detalhe} onChange={(e) => setDetalhe(e.target.value)} placeholder="Comprou no Alphaville I, à vista." className="min-h-16" />
        </div>
        {erro && (
          <p role="alert" className="text-sm text-sla">
            Escolha um motivo para continuar.
          </p>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={fechar}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              if (!motivo) return setErro(true)
              onConfirmar(detalhe.trim() ? `${motivo} — ${detalhe.trim()}` : motivo)
              setMotivo(null)
              setDetalhe("")
            }}
          >
            Marcar como perdido
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
