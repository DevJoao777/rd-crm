"use client"

import { cn } from "cn"
import { Copy, Eye, EyeOff, RefreshCw, Trash2 } from "lucide-react"
import Link from "next/link"
import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { excluirMapeamento, gerarNovoTokenWebhook, salvarMapeamento, simularLead } from "@/server/acoes/configuracoes"

const selectBase =
  "h-11 w-full border-0 border-b border-pedra/60 bg-transparent px-0 text-base text-ink-1 outline-none focus-visible:border-champanhe md:h-10 md:text-sm [&>option]:bg-surface-3"

async function copiar(texto: string) {
  try {
    await navigator.clipboard.writeText(texto)
    toast("Copiado")
  } catch {
    toast.error("Não foi possível copiar. Selecione e copie manualmente.")
  }
}

export function BlocoCodigo({ texto, multilinha }: { texto: string; multilinha?: boolean }) {
  return (
    <div className="flex items-start gap-2 border border-line bg-surface-1">
      <pre className={cn("min-w-0 flex-1 overflow-x-auto px-3 py-2.5 font-mono text-[0.8125rem] text-ink-1", !multilinha && "whitespace-nowrap")}>{texto}</pre>
      <Button variant="ghost" size="icon-sm" onClick={() => copiar(texto)} aria-label="Copiar">
        <Copy aria-hidden />
      </Button>
    </div>
  )
}

export function TokenWebhook({ token, doAmbiente }: { token: string; doAmbiente: boolean }) {
  const [visivel, setVisivel] = useState(false)
  const [pendente, iniciar] = useTransition()
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2 border border-line bg-surface-1">
        <code className="min-w-0 flex-1 truncate px-3 py-2.5 font-mono text-[0.8125rem] text-ink-1">{visivel ? token : "•".repeat(24)}</code>
        <Button variant="ghost" size="icon-sm" onClick={() => setVisivel(!visivel)} aria-label={visivel ? "Ocultar token" : "Mostrar token"}>
          {visivel ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
        </Button>
        <Button variant="ghost" size="icon-sm" onClick={() => copiar(token)} aria-label="Copiar token">
          <Copy aria-hidden />
        </Button>
      </div>
      {doAmbiente ? (
        <p className="t-legenda text-ink-3">Vem da variável WEBHOOK_TOKEN do ambiente.</p>
      ) : (
        <Button
          variant="ghost"
          size="sm"
          className="self-start"
          disabled={pendente}
          onClick={() =>
            iniciar(async () => {
              const r = await gerarNovoTokenWebhook()
              if (r.ok) toast("Novo token gerado. Atualize as landing pages e o Make.")
              else toast.error(r.erro)
            })
          }
        >
          <RefreshCw aria-hidden /> Gerar novo token
        </Button>
      )}
    </div>
  )
}

const TIPOS = { anuncio: "Anúncio", conjunto: "Conjunto de anúncios", campanha: "Campanha", formulario: "Formulário" } as const

export function ListaMapeamentos({ mapeamentos }: { mapeamentos: { id: string; tipo: string; chave: string; rotulo: string | null; imovel: string; codigo: string }[] }) {
  const [, iniciar] = useTransition()
  if (!mapeamentos.length) return <p className="t-legenda text-ink-3">Nenhum vínculo ainda.</p>
  return (
    <ul className="flex flex-col border border-line">
      {mapeamentos.map((m) => (
        <li key={m.id} className="flex items-center gap-3 border-b border-line px-3 py-2.5 last:border-b-0">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm text-ink-1">
              {TIPOS[m.tipo as keyof typeof TIPOS] ?? m.tipo} <span className="font-mono text-ink-2">{m.chave}</span>
              {m.rotulo && <span className="text-ink-3"> · {m.rotulo}</span>}
            </span>
            <span className="block truncate t-legenda text-ink-3">
              → {m.imovel} ({m.codigo})
            </span>
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Remover vínculo"
            onClick={() =>
              iniciar(async () => {
                const r = await excluirMapeamento(m.id)
                if (r.ok) toast("Vínculo removido")
                else toast.error(r.erro)
              })
            }
          >
            <Trash2 aria-hidden />
          </Button>
        </li>
      ))}
    </ul>
  )
}

export function FormMapeamento({ imoveis }: { imoveis: { id: string; titulo: string; codigo: string }[] }) {
  const [tipo, setTipo] = useState<keyof typeof TIPOS>("campanha")
  const [erro, setErro] = useState<string | null>(null)
  const [pendente, iniciar] = useTransition()
  const [chave, setChave] = useState(0)
  return (
    <form
      key={chave}
      action={(f) =>
        iniciar(async () => {
          setErro(null)
          const r = await salvarMapeamento({ tipo, chave: String(f.get("chave") ?? ""), rotulo: String(f.get("rotulo") ?? ""), imovelId: String(f.get("imovel") ?? "") })
          if (!r.ok) return setErro(r.erro)
          toast.success("Vínculo salvo")
          setChave((k) => k + 1)
        })
      }
      className="grid grid-cols-[minmax(0,1fr)] gap-4 border border-dashed border-line-strong p-4 md:grid-cols-[180px_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end"
    >
      <label className="flex flex-col gap-2">
        <span className="t-secao text-ink-3">Tipo</span>
        <select value={tipo} onChange={(e) => setTipo(e.target.value as keyof typeof TIPOS)} className={selectBase}>
          {Object.entries(TIPOS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-col gap-2">
        <Label htmlFor="map-chave">ID no Meta</Label>
        <Input id="map-chave" name="chave" inputMode="numeric" placeholder="120214567890123456" required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="map-rotulo">Nome (opcional)</Label>
        <Input id="map-rotulo" name="rotulo" placeholder="Lançamento Supremo · set/26" />
      </div>
      <label className="flex flex-col gap-2">
        <span className="t-secao text-ink-3">Imóvel</span>
        <select name="imovel" required defaultValue="" className={selectBase}>
          <option value="" disabled>
            Escolha…
          </option>
          {imoveis.map((i) => (
            <option key={i.id} value={i.id}>
              {i.titulo} ({i.codigo})
            </option>
          ))}
        </select>
      </label>
      <Button type="submit" variant="secondary" disabled={pendente}>
        Vincular
      </Button>
      {erro && (
        <p role="alert" className="text-sm text-sla md:col-span-5">
          {erro}
        </p>
      )}
    </form>
  )
}

export function SimuladorLead({ exemploImovel }: { exemploImovel: string }) {
  const [origem, setOrigem] = useState<"meta_form" | "landing_page">("meta_form")
  const [erro, setErro] = useState<string | null>(null)
  const [resultado, setResultado] = useState<{ status: string; oportunidadeId?: string } | null>(null)
  const [pendente, iniciar] = useTransition()
  const [chave, setChave] = useState(0)
  return (
    <form
      key={chave}
      action={(f) =>
        iniciar(async () => {
          setErro(null)
          setResultado(null)
          const r = await simularLead({
            nome: String(f.get("nome") ?? ""),
            telefone: String(f.get("telefone") ?? ""),
            email: String(f.get("email") ?? ""),
            origem,
            campanha: String(f.get("campanha") ?? "") || undefined,
            mensagem: String(f.get("mensagem") ?? "") || undefined,
          })
          if (!r.ok) return setErro(r.erro)
          setResultado(r.data!)
          toast.success(r.data!.status === "conversao" ? "Telefone já existia: nova conversão registrada" : "Lead simulado criado")
        })
      }
      className="grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-2"
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="sim-nome">Nome</Label>
        <Input id="sim-nome" name="nome" required placeholder="Lead de teste" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="sim-tel">Telefone</Label>
        <Input id="sim-tel" name="telefone" required inputMode="tel" placeholder="(65) 99999-0000" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="sim-email">E-mail (opcional)</Label>
        <Input id="sim-email" name="email" type="email" />
      </div>
      <fieldset>
        <legend className="t-secao mb-2 text-ink-3">Origem</legend>
        <div className="flex gap-1.5">
          {(
            [
              ["meta_form", "Meta · formulário"],
              ["landing_page", "Landing page"],
            ] as const
          ).map(([k, v]) => (
            <button
              key={k}
              type="button"
              aria-pressed={origem === k}
              onClick={() => setOrigem(k)}
              className="min-h-10 border border-line px-3 text-[0.8125rem] text-ink-2 aria-pressed:border-champanhe aria-pressed:bg-champanhe-soft aria-pressed:text-ink-1 md:min-h-9"
            >
              {v}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-col gap-2">
        <Label htmlFor="sim-campanha">Nome do formulário ou campanha</Label>
        <Input id="sim-campanha" name="campanha" placeholder={`${exemploImovel} · Interesse`} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="sim-msg">Mensagem (opcional)</Label>
        <Textarea id="sim-msg" name="mensagem" placeholder="Tenho interesse na casa do Supremo Itália." className="min-h-11" />
      </div>
      <div className="flex flex-wrap items-center gap-4 md:col-span-2">
        <Button type="submit" variant="primary" disabled={pendente}>
          {pendente ? "Enviando…" : "Simular chegada"}
        </Button>
        {resultado?.oportunidadeId && (
          <Link
            href={`/oportunidades/${resultado.oportunidadeId}`}
            onClick={() => setChave((k) => k + 1)}
            className="text-sm text-ink-1 underline decoration-champanhe underline-offset-4"
          >
            {resultado.status === "a_definir" ? "Abrir lead (imóvel a definir)" : "Abrir o lead criado"}
          </Link>
        )}
        {erro && (
          <p role="alert" className="text-sm text-sla">
            {erro}
          </p>
        )}
      </div>
    </form>
  )
}
