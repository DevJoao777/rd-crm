"use client"

import { Trash2 } from "lucide-react"
import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { Origem } from "@/db/schema"
import { ORIGENS } from "@/lib/domain"
import { lerNumero, reais } from "@/lib/format"
import { excluirInvestimento, salvarInvestimento } from "@/server/acoes/investimentos"

const selectBase =
  "h-11 w-full border-0 border-b border-pedra/60 bg-transparent px-0 text-base text-ink-1 outline-none focus-visible:border-champanhe md:h-10 md:text-sm [&>option]:bg-surface-3"

const nomeMes = (iso: string) => {
  const [a, m] = iso.split("-")
  return `${["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"][Number(m) - 1]}/${a!.slice(2)}`
}

type Lancado = { id: string; mes: string; origem: Origem; campanha: string; valor: number }

/*
 * Lançamento manual do investimento em mídia por mês e campanha (base do custo por lead).
 * O nome da campanha precisa bater com o que chega nos leads; o campo sugere os que já chegaram.
 */
export function Investimentos({ lancados, campanhas, mesAtual }: { lancados: Lancado[]; campanhas: string[]; mesAtual: string }) {
  const [erro, setErro] = useState<string | null>(null)
  const [pendente, iniciar] = useTransition()
  const [chave, setChave] = useState(0)

  return (
    <div className="flex flex-col gap-5">
      <form
        key={chave}
        action={(f) =>
          iniciar(async () => {
            setErro(null)
            const r = await salvarInvestimento({
              mes: String(f.get("mes") ?? ""),
              origem: String(f.get("origem") ?? "meta_form") as Origem,
              campanha: String(f.get("campanha") ?? ""),
              valor: lerNumero(f.get("valor")) ?? 0,
            })
            if (!r.ok) return setErro(r.erro)
            toast.success("Investimento lançado")
            setChave((k) => k + 1)
          })
        }
        className="grid grid-cols-2 gap-4 border border-dashed border-line-strong p-4 md:grid-cols-[150px_180px_minmax(0,1fr)_160px_auto] md:items-end"
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="inv-mes">Mês</Label>
          <Input id="inv-mes" name="mes" type="month" required defaultValue={mesAtual} />
        </div>
        <label className="flex flex-col gap-2">
          <span className="t-secao text-ink-3">Origem</span>
          <select name="origem" defaultValue="meta_form" className={selectBase}>
            {(Object.entries(ORIGENS) as [Origem, string][]).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <div className="col-span-2 flex flex-col gap-2 md:col-span-1">
          <Label htmlFor="inv-campanha">Campanha (em branco = geral da origem)</Label>
          <Input id="inv-campanha" name="campanha" list="inv-campanhas" autoComplete="off" placeholder="Supremo Itália · Lançamento" />
          <datalist id="inv-campanhas">
            {campanhas.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="inv-valor">Investido (R$)</Label>
          <Input id="inv-valor" name="valor" required inputMode="decimal" autoComplete="off" placeholder="4.500" className="t-valor" />
        </div>
        <Button type="submit" variant="secondary" disabled={pendente} className="self-end">
          Lançar
        </Button>
        {erro && (
          <p role="alert" className="col-span-2 text-sm text-sla md:col-span-5">
            {erro}
          </p>
        )}
      </form>

      {lancados.length > 0 && (
        <ul className="flex flex-col border border-line">
          {lancados.map((l) => (
            <li key={l.id} className="flex items-center gap-3 border-b border-line px-3 py-2 last:border-b-0">
              <span className="w-14 shrink-0 t-valor t-legenda text-ink-3">{nomeMes(l.mes)}</span>
              <span className="min-w-0 flex-1 truncate text-sm text-ink-1">
                {ORIGENS[l.origem]}
                <span className="text-ink-3"> · {l.campanha || "geral"}</span>
              </span>
              <span className="t-valor text-sm text-ink-1">{reais(l.valor)}</span>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Excluir lançamento"
                onClick={() =>
                  iniciar(async () => {
                    const r = await excluirInvestimento(l.id)
                    if (r.ok) toast("Lançamento excluído")
                    else toast.error(r.erro)
                  })
                }
              >
                <Trash2 aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
