"use client"

import { TZDate } from "@date-fns/tz"
import { format } from "date-fns"
import { Plus } from "lucide-react"
import { startTransition, useActionState, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { TZ } from "@/lib/expediente"
import { criarTarefa } from "@/server/actions"

const SUGESTOES = ["Retomar contato", "Enviar fotos e vídeo", "Confirmar visita", "Follow-up pós-visita", "Cobrar retorno da proposta"]

function amanhaAs(h: number) {
  const z = new TZDate(new Date(), TZ)
  return { data: format(new TZDate(z.getFullYear(), z.getMonth(), z.getDate() + 1, h, 0, 0, TZ), "yyyy-MM-dd"), hora: `${String(h).padStart(2, "0")}:00` }
}

export function NovaTarefa({ oportunidadeId, gatilho }: { oportunidadeId?: string; gatilho?: React.ReactNode }) {
  const [aberto, setAberto] = useState(false)
  const padrao = amanhaAs(9)
  const [estado, acao, pendente] = useActionState(
    async (prev: { chave: number; erro?: string }, form: FormData): Promise<{ chave: number; erro?: string }> => {
      const r = await criarTarefa({
        oportunidadeId: oportunidadeId ?? null,
        titulo: String(form.get("titulo") ?? ""),
        data: String(form.get("data") ?? ""),
        hora: String(form.get("hora") ?? ""),
      })
      if (!r.ok) return { ...prev, erro: r.erro }
      startTransition(() => setAberto(false))
      toast.success("Tarefa criada")
      return { chave: prev.chave + 1 }
    },
    { chave: 0 },
  )
  const [titulo, setTitulo] = useState("")

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        {gatilho ?? (
          <Button variant="secondary">
            <Plus aria-hidden />
            Nova tarefa
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nova tarefa</DialogTitle>
          <DialogDescription>Ela aparece na sua lista de Hoje no dia do vencimento.</DialogDescription>
        </DialogHeader>
        <form action={acao} key={estado.chave} className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <Label htmlFor="tarefa-titulo">O que fazer</Label>
            <Input id="tarefa-titulo" name="titulo" required value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Retomar contato e enviar o vídeo" />
            <div className="flex flex-wrap gap-1.5">
              {SUGESTOES.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setTitulo(s)}
                  className="rounded-xs border border-line px-2 py-1.5 t-legenda text-ink-2 transition-colors hover:border-champanhe hover:text-ink-1"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="tarefa-data">Data</Label>
              <Input id="tarefa-data" name="data" type="date" required defaultValue={padrao.data} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="tarefa-hora">Hora</Label>
              <Input id="tarefa-hora" name="hora" type="time" required defaultValue={padrao.hora} step={900} />
            </div>
          </div>
          {estado.erro && (
            <p role="alert" className="text-sm text-sla">
              {estado.erro}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" variant="primary" disabled={pendente}>
              {pendente ? "Criando…" : "Criar tarefa"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
