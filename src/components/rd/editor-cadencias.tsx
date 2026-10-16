"use client"

import { cn } from "cn"
import { Plus, Trash2 } from "lucide-react"
import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { CadenciaRegra, Etapa } from "@/db/schema"
import { ETAPAS } from "@/lib/domain"
import { excluirRegraCadencia, salvarRegraCadencia } from "@/server/acoes/configuracoes"

const COM_CADENCIA = ETAPAS.filter((e) => e.id !== "ganho" && e.id !== "perdido")
const HORAS = Array.from({ length: 14 }, (_, i) => 7 + i)

type Rascunho = { id?: string; etapa: Etapa; diasUteis: number; hora: number; titulo: string; para: "responsavel" | "corretor"; ativo: boolean }

const selectBase =
  "h-11 border-0 border-b border-pedra/60 bg-transparent px-0 text-base text-ink-1 outline-none focus-visible:border-champanhe md:h-10 md:text-sm [&>option]:bg-surface-3"

function LinhaRegra({ inicial, onRemovida }: { inicial: Rascunho; onRemovida?: () => void }) {
  const [r, setR] = useState(inicial)
  const [pendente, iniciar] = useTransition()
  const alterada = JSON.stringify(r) !== JSON.stringify(inicial) || !inicial.id
  const salvar = () =>
    iniciar(async () => {
      const res = await salvarRegraCadencia(r)
      if (res.ok) {
        toast.success("Cadência salva")
        if (!inicial.id) onRemovida?.()
      } else toast.error(res.erro)
    })
  const excluir = () =>
    iniciar(async () => {
      if (!r.id) return onRemovida?.()
      const res = await excluirRegraCadencia(r.id)
      if (res.ok) toast("Regra removida")
      else toast.error(res.erro)
    })
  return (
    // Celular: D+ e hora lado a lado, tarefa inteira, "para" ao lado dos controles e Salvar largo embaixo.
    <li
      className={cn(
        "grid grid-cols-2 items-end gap-x-4 gap-y-3 border-b border-line py-4 last:border-b-0 md:grid-cols-[88px_88px_minmax(0,1fr)_140px_auto] md:gap-3 md:py-3",
        !r.ativo && "opacity-60",
      )}
    >
      <label className="flex flex-col gap-1">
        <span className="t-secao text-ink-3">D +</span>
        <Input type="number" min={0} max={120} value={r.diasUteis} onChange={(e) => setR({ ...r, diasUteis: Number(e.target.value) })} aria-label="Dias úteis" />
      </label>
      <label className="flex flex-col gap-1">
        <span className="t-secao text-ink-3">Hora</span>
        <select value={r.hora} onChange={(e) => setR({ ...r, hora: Number(e.target.value) })} className={selectBase} aria-label="Hora">
          {HORAS.map((h) => (
            <option key={h} value={h}>
              {String(h).padStart(2, "0")}:00
            </option>
          ))}
        </select>
      </label>
      <label className="col-span-2 flex flex-col gap-1 md:col-span-1">
        <span className="t-secao text-ink-3">Tarefa</span>
        <Input value={r.titulo} onChange={(e) => setR({ ...r, titulo: e.target.value })} placeholder="Follow-up pós-visita (D+1)" />
      </label>
      <label className="flex flex-col gap-1">
        <span className="t-secao text-ink-3">Para</span>
        <select value={r.para} onChange={(e) => setR({ ...r, para: e.target.value as Rascunho["para"] })} className={selectBase}>
          <option value="responsavel">Pré-venda</option>
          <option value="corretor">Corretor</option>
        </select>
      </label>
      <div className="flex items-center justify-end gap-1 md:justify-start">
        <button
          type="button"
          role="switch"
          aria-checked={r.ativo}
          onClick={() => setR({ ...r, ativo: !r.ativo })}
          className="h-11 border border-line px-3 t-secao text-ink-3 aria-checked:border-champanhe aria-checked:text-ink-1 md:h-10"
        >
          {r.ativo ? "Ativa" : "Pausada"}
        </button>
        <Button variant="ghost" size="icon-sm" onClick={excluir} disabled={pendente} aria-label="Remover regra">
          <Trash2 aria-hidden />
        </Button>
        {alterada && (
          <Button variant="primary" size="sm" onClick={salvar} disabled={pendente} className="hidden md:inline-flex">
            Salvar
          </Button>
        )}
      </div>
      {alterada && (
        <Button variant="primary" onClick={salvar} disabled={pendente} className="col-span-2 md:hidden">
          Salvar
        </Button>
      )}
    </li>
  )
}

export function EditorCadencias({ regras }: { regras: CadenciaRegra[] }) {
  const [novas, setNovas] = useState<{ chave: number; etapa: Etapa }[]>([])
  return (
    <div className="flex flex-col gap-8">
      {COM_CADENCIA.map((e) => {
        const daEtapa = regras.filter((r) => r.etapa === e.id)
        const rascunhos = novas.filter((n) => n.etapa === e.id)
        return (
          <section key={e.id} className="flex flex-col gap-1">
            <header className="flex items-center justify-between border-b border-line pb-2">
              <h2 className="t-rotulo text-champanhe-ink">{e.nome}</h2>
              <Button variant="ghost" size="sm" onClick={() => setNovas((n) => [...n, { chave: Date.now(), etapa: e.id }])}>
                <Plus aria-hidden /> Tarefa
              </Button>
            </header>
            {daEtapa.length === 0 && rascunhos.length === 0 && <p className="py-3 t-legenda text-ink-3">Sem tarefas automáticas nesta etapa.</p>}
            <ul>
              {daEtapa.map((r) => (
                <LinhaRegra key={`${r.id}-${r.diasUteis}-${r.hora}-${r.titulo}-${r.para}-${r.ativo}`} inicial={{ id: r.id, etapa: r.etapa, diasUteis: r.diasUteis, hora: r.hora, titulo: r.titulo, para: r.para as Rascunho["para"], ativo: r.ativo }} />
              ))}
              {rascunhos.map((n) => (
                <LinhaRegra
                  key={n.chave}
                  inicial={{ etapa: n.etapa, diasUteis: 1, hora: 10, titulo: "", para: "responsavel", ativo: true }}
                  onRemovida={() => setNovas((x) => x.filter((y) => y.chave !== n.chave))}
                />
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
