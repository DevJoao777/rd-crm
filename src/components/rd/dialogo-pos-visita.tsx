"use client"

import { cn } from "cn"
import { ClipboardCheck, Flame, Snowflake, Thermometer } from "lucide-react"
import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import type { Temperatura } from "@/db/schema"
import { OBJECOES, PROXIMOS_PASSOS, TEMPERATURAS, type ProximoPasso } from "@/lib/domain"
import { dataHora } from "@/lib/format"
import { registrarPosVisita } from "@/server/acoes/visitas"

export type VisitaParaPosVisita = { id: string; agendadaPara: Date | string; lead: string; imovel: string }

const TEMP = { fria: Snowflake, morna: Thermometer, quente: Flame } as const

const pill =
  "min-h-10 border border-line px-3 text-[0.8125rem] text-ink-2 transition-colors hover:border-line-strong aria-pressed:border-champanhe aria-pressed:bg-champanhe-soft aria-pressed:text-ink-1 md:min-h-9"

/*
 * Pós-visita em até 30 segundos: compareceu? temperatura, objeções e próximo passo.
 * Gera a etapa "Visita realizada" (com as tarefas D+1, D+3 e D+7) e a tarefa do próximo passo.
 */
export function DialogoPosVisita({ visita, gatilho, onConcluido }: { visita: VisitaParaPosVisita; gatilho?: React.ReactNode; onConcluido?: () => void }) {
  const [aberto, setAberto] = useState(false)
  const [compareceu, setCompareceu] = useState(true)
  const [temperatura, setTemperatura] = useState<Temperatura | null>(null)
  const [objecoes, setObjecoes] = useState<string[]>([])
  const [passo, setPasso] = useState<ProximoPasso | null>(null)
  const [dataPasso, setDataPasso] = useState("")
  const [detalhe, setDetalhe] = useState("")
  const [feedback, setFeedback] = useState("")
  const [erro, setErro] = useState<string | null>(null)
  const [pendente, iniciar] = useTransition()

  const enviar = () => {
    setErro(null)
    if (compareceu && !temperatura) return setErro("Indique a temperatura do lead depois da visita.")
    if (compareceu && !passo) return setErro("Escolha o próximo passo.")
    iniciar(async () => {
      const r = await registrarPosVisita({
        visitaId: visita.id,
        compareceu,
        temperatura: compareceu ? temperatura : null,
        objecoes: compareceu ? (objecoes as (typeof OBJECOES)[number][]) : [],
        objecoesDetalhe: detalhe || undefined,
        proximoPasso: compareceu ? passo : null,
        proximoPassoData: dataPasso || undefined,
        feedback: feedback || undefined,
      })
      if (!r.ok) return setErro(r.erro)
      setAberto(false)
      onConcluido?.()
      toast.success(compareceu ? "Pós-visita registrado" : "Não comparecimento registrado", {
        description: compareceu ? "As tarefas de follow-up foram criadas." : "Criamos a tarefa para remarcar a visita.",
      })
    })
  }

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        {gatilho ?? (
          <Button variant="primary" size="sm">
            <ClipboardCheck aria-hidden />
            Registrar pós-visita
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Como foi a visita?</DialogTitle>
          <DialogDescription>
            {visita.lead} · {visita.imovel} · {dataHora(visita.agendadaPara)}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-6">
          <fieldset>
            <legend className="t-secao mb-2 text-ink-3">O cliente compareceu?</legend>
            <div className="grid grid-cols-2 gap-1.5">
              {([true, false] as const).map((v) => (
                <button key={String(v)} type="button" aria-pressed={compareceu === v} onClick={() => setCompareceu(v)} className={pill}>
                  {v ? "Sim, a visita aconteceu" : "Não compareceu"}
                </button>
              ))}
            </div>
          </fieldset>

          {compareceu && (
            <>
              <fieldset>
                <legend className="t-secao mb-2 text-ink-3">Temperatura depois da visita</legend>
                <div className="grid grid-cols-3 gap-1.5">
                  {(["fria", "morna", "quente"] as const).map((t) => {
                    const Icone = TEMP[t]
                    return (
                      <button key={t} type="button" aria-pressed={temperatura === t} onClick={() => setTemperatura(t)} className={cn(pill, "flex items-center justify-center gap-1.5")}>
                        <Icone className="size-3.5" aria-hidden />
                        {TEMPERATURAS[t]}
                      </button>
                    )
                  })}
                </div>
              </fieldset>

              <fieldset>
                <legend className="t-secao mb-2 text-ink-3">Objeções (se houver)</legend>
                <div className="flex flex-wrap gap-1.5">
                  {OBJECOES.map((o) => (
                    <button
                      key={o}
                      type="button"
                      aria-pressed={objecoes.includes(o)}
                      onClick={() => setObjecoes((atual) => (atual.includes(o) ? atual.filter((x) => x !== o) : [...atual, o]))}
                      className={pill}
                    >
                      {o}
                    </button>
                  ))}
                </div>
                {objecoes.length > 0 && (
                  <Textarea value={detalhe} onChange={(e) => setDetalhe(e.target.value)} placeholder="Achou a taxa alta; a esposa quer ver de novo com luz da manhã." className="mt-3 min-h-16" aria-label="Detalhe das objeções" />
                )}
              </fieldset>

              <fieldset>
                <legend className="t-secao mb-2 text-ink-3">Próximo passo</legend>
                <div className="flex flex-col gap-1.5">
                  {(Object.entries(PROXIMOS_PASSOS) as [ProximoPasso, string][]).map(([k, v]) => (
                    <button key={k} type="button" aria-pressed={passo === k} onClick={() => setPasso(k)} className={cn(pill, "text-left")}>
                      {v}
                    </button>
                  ))}
                </div>
                {passo && passo !== "nutrir" && (
                  <div className="mt-3 flex flex-col gap-2">
                    <Label htmlFor="pv-data">Para quando (opcional)</Label>
                    <Input id="pv-data" type="date" value={dataPasso} onChange={(e) => setDataPasso(e.target.value)} />
                  </div>
                )}
              </fieldset>
            </>
          )}

          <div className="flex flex-col gap-2">
            <Label htmlFor="pv-feedback">{compareceu ? "Impressões do cliente" : "O que aconteceu"}</Label>
            <Textarea
              id="pv-feedback"
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder={compareceu ? "Gostou da integração com a piscina; achou a suíte master menor do que esperava." : "Avisou em cima da hora; pediu para remarcar no sábado."}
              className="min-h-20"
            />
          </div>

          {erro && (
            <p role="alert" className="text-sm text-sla">
              {erro}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => setAberto(false)}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={enviar} disabled={pendente}>
            {pendente ? "Salvando…" : "Salvar pós-visita"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
