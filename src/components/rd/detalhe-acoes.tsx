"use client"

import { TZDate } from "@date-fns/tz"
import { cn } from "cn"
import { format } from "date-fns"
import { ArrowRightLeft, CalendarPlus, ChevronDown, Flame, MoreHorizontal, Plus, ShieldAlert, Snowflake, Thermometer, Trash2, UserRound } from "lucide-react"
import { useRouter } from "next/navigation"
import { startTransition, useActionState, useState, useTransition } from "react"
import { toast } from "sonner"
import type { Etapa, Papel, Temperatura } from "@/db/schema"
import { ETAPAS, FORMAS_PAGAMENTO, PAPEIS, PRAZOS_COMPRA, TEMPERATURAS } from "@/lib/domain"
import { TZ } from "@/lib/expediente"
import { reaisCurto } from "@/lib/format"
import {
  adicionarInteresse,
  agendarVisita,
  anonimizarLead,
  atribuir,
  definirTemperatura,
  excluirLead,
  moverEtapa,
  salvarQualificacao,
} from "@/server/actions"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { DialogoPerda } from "./dialogo-perda"
import { Avatar, FotoImovel } from "./primitivos"

type Membro = { id: string; nome: string; papel: Papel }

/* ─── Mover etapa ─────────────────────────────────────────────────── */
export function MoverEtapa({ id, etapa, nome, motivos, compacto }: { id: string; etapa: Etapa; nome: string; motivos: { id: string; nome: string }[]; compacto?: boolean }) {
  const [perda, setPerda] = useState(false)
  const [pendente, iniciar] = useTransition()
  const mover = (para: Etapa, motivoPerda?: string) =>
    iniciar(async () => {
      const r = await moverEtapa({ id, para, motivoPerda })
      if (r.ok) toast(`Movido para ${ETAPAS.find((e) => e.id === para)?.nome}`)
      else toast.error(r.erro)
    })
  const atual = ETAPAS.findIndex((e) => e.id === etapa)
  const proxima = !compacto && ETAPAS[atual + 1] && atual < 6 ? ETAPAS[atual + 1] : null
  return (
    <>
      <div className="flex">
        {proxima && (
          <Button variant="secondary" className="rounded-r-none border-r-0" disabled={pendente} onClick={() => mover(proxima.id)}>
            Avançar para {proxima.nome.toLowerCase()}
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="secondary" size={proxima || compacto ? "icon" : "default"} className={cn(proxima && "rounded-l-none")} aria-label="Escolher etapa">
              {!proxima && !compacto && "Mudar etapa"}
              {compacto ? <ArrowRightLeft aria-hidden /> : <ChevronDown aria-hidden />}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="t-secao text-ink-3">Mover para</DropdownMenuLabel>
            {ETAPAS.filter((e) => e.id !== etapa).map((e) => (
              <DropdownMenuItem
                key={e.id}
                onSelect={() => (e.id === "perdido" ? setPerda(true) : mover(e.id))}
                className={cn(e.id === "perdido" && "text-sla", e.id === "ganho" && "text-ganho")}
              >
                {e.nome}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <DialogoPerda aberto={perda} nome={nome} motivos={motivos} onCancelar={() => setPerda(false)} onConfirmar={(m) => (setPerda(false), mover("perdido", m))} />
    </>
  )
}

/* ─── Temperatura ─────────────────────────────────────────────────── */
const TEMP_ICONE = { fria: Snowflake, morna: Thermometer, quente: Flame }
const TEMP_COR = { fria: "aria-checked:border-fria aria-checked:text-fria", morna: "aria-checked:border-morna aria-checked:text-morna", quente: "aria-checked:border-quente aria-checked:text-quente" }
export function SeletorTemperatura({ id, atual }: { id: string; atual: Temperatura | null }) {
  const [valor, setValor] = useState(atual)
  const [, iniciar] = useTransition()
  return (
    <div role="radiogroup" aria-label="Temperatura do lead" className="flex gap-1.5">
      {(["fria", "morna", "quente"] as const).map((t) => {
        const Icone = TEMP_ICONE[t]
        return (
          <button
            key={t}
            role="radio"
            aria-checked={valor === t}
            onClick={() => {
              const novo = valor === t ? null : t
              setValor(novo)
              iniciar(async () => void (await definirTemperatura({ id, temperatura: novo })))
            }}
            className={cn("flex h-10 flex-1 items-center justify-center gap-1.5 rounded-sm border border-line t-secao text-ink-3 transition-colors hover:border-line-strong md:h-9", TEMP_COR[t])}
          >
            <Icone className="size-3.5" aria-hidden />
            {TEMPERATURAS[t]}
          </button>
        )
      })}
    </div>
  )
}

/* ─── Agendar visita ──────────────────────────────────────────────── */
type OpcaoAgendar = { id: string; lead: string; imovel: string; corretorId: string | null }

const DURACOES = [
  [45, "45 min"],
  [60, "1 h"],
  [90, "1 h 30"],
  [120, "2 h"],
] as const

export function AgendarVisita({
  oportunidadeId,
  oportunidades,
  equipe,
  corretorAtual,
  gatilho,
  dataInicial,
  horaInicial,
}: {
  oportunidadeId?: string
  oportunidades?: OpcaoAgendar[]
  equipe: Membro[]
  corretorAtual: string | null
  gatilho?: React.ReactNode
  dataInicial?: string
  horaInicial?: string
}) {
  const [aberto, setAberto] = useState(false)
  const corretores = equipe.filter((m) => m.papel !== "pre_venda")
  const [opId, setOpId] = useState(oportunidadeId ?? "")
  const [busca, setBusca] = useState("")
  const [conduz, setConduz] = useState(corretorAtual ?? corretores[0]?.id ?? "")
  const [duracao, setDuracao] = useState(60)
  const z = new TZDate(new Date(), TZ)
  const amanha = format(new TZDate(z.getFullYear(), z.getMonth(), z.getDate() + 1, 10, 0, 0, TZ), "yyyy-MM-dd")
  const escolhida = oportunidades?.find((o) => o.id === opId)
  const filtradas = (oportunidades ?? [])
    .filter((o) => !busca.trim() || `${o.lead} ${o.imovel}`.toLowerCase().includes(busca.trim().toLowerCase()))
    .slice(0, 8)
  const [estado, acao, pendente] = useActionState(async (_: string | null, form: FormData) => {
    if (!opId) return "Escolha o lead da visita."
    const r = await agendarVisita({
      oportunidadeId: opId,
      data: String(form.get("data")),
      hora: String(form.get("hora")),
      duracaoMin: duracao,
      conduzidaPorId: conduz,
      observacoes: String(form.get("observacoes") ?? "") || undefined,
    })
    if (!r.ok) return r.erro
    startTransition(() => {
      setAberto(false)
      if (!oportunidadeId) setOpId("")
    })
    toast.success("Visita agendada", { description: "O CRM cria a tarefa de confirmar na véspera." })
    return null
  }, null)

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        {gatilho ?? (
          <Button variant="secondary">
            <CalendarPlus aria-hidden />
            Agendar visita
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Agendar visita</DialogTitle>
          <DialogDescription>O corretor recebe a visita na agenda e passa a ver este cliente.</DialogDescription>
        </DialogHeader>
        <form action={acao} className="flex flex-col gap-5">
          {!oportunidadeId && (
            <fieldset className="flex flex-col gap-2">
              <legend className="t-secao mb-2 text-ink-3">Lead</legend>
              {escolhida ? (
                <div className="flex items-center justify-between gap-3 border border-champanhe px-3 py-2">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-ink-1">{escolhida.lead}</span>
                    <span className="block truncate t-legenda text-ink-3">{escolhida.imovel}</span>
                  </span>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setOpId("")}>
                    Trocar
                  </Button>
                </div>
              ) : (
                <>
                  <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar pelo nome ou imóvel" aria-label="Buscar lead" />
                  <ul className="flex max-h-56 flex-col overflow-y-auto">
                    {filtradas.map((o) => (
                      <li key={o.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setOpId(o.id)
                            if (o.corretorId) setConduz(o.corretorId)
                          }}
                          className="flex min-h-11 w-full flex-col justify-center border-b border-line px-1 text-left transition-colors hover:bg-surface-1"
                        >
                          <span className="truncate text-sm text-ink-1">{o.lead}</span>
                          <span className="truncate t-legenda text-ink-3">{o.imovel}</span>
                        </button>
                      </li>
                    ))}
                    {filtradas.length === 0 && <li className="py-3 t-legenda text-ink-3">Nenhum lead ativo com imóvel definido encontrado.</li>}
                  </ul>
                </>
              )}
            </fieldset>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="visita-data">Data</Label>
              <Input id="visita-data" name="data" type="date" required defaultValue={dataInicial ?? amanha} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="visita-hora">Hora</Label>
              <Input id="visita-hora" name="hora" type="time" required defaultValue={horaInicial ?? "10:00"} step={900} />
            </div>
          </div>
          <fieldset>
            <legend className="t-secao mb-2 text-ink-3">Duração</legend>
            <div className="flex flex-wrap gap-1.5">
              {DURACOES.map(([min, rotulo]) => (
                <button
                  key={min}
                  type="button"
                  aria-pressed={duracao === min}
                  onClick={() => setDuracao(min)}
                  className="min-h-10 border border-line px-3 text-[0.8125rem] text-ink-2 aria-pressed:border-champanhe aria-pressed:bg-champanhe-soft aria-pressed:text-ink-1 md:min-h-9"
                >
                  {rotulo}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="flex flex-col gap-2">
            <legend className="t-secao mb-2 text-ink-3">Quem conduz</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {corretores.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={conduz === m.id}
                  onClick={() => setConduz(m.id)}
                  className="flex min-h-12 items-center gap-2.5 border border-line px-3 text-left transition-colors hover:border-line-strong aria-pressed:border-champanhe aria-pressed:bg-champanhe-soft"
                >
                  <Avatar nome={m.nome} tamanho="sm" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm text-ink-1">{m.nome}</span>
                    <span className="block t-legenda text-ink-3">{PAPEIS[m.papel]}</span>
                  </span>
                </button>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-col gap-2">
            <Label htmlFor="visita-obs">Observações</Label>
            <Textarea id="visita-obs" name="observacoes" placeholder="Vem com a esposa; quer ver a área gourmet com luz do fim de tarde." className="min-h-16" />
          </div>
          {estado && (
            <p role="alert" className="text-sm text-sla">
              {estado}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" variant="primary" disabled={pendente}>
              {pendente ? "Agendando…" : "Agendar visita"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/* ─── Qualificação ────────────────────────────────────────────────── */
type Qualif = {
  leadId: string
  email: string | null
  capacidadeCompra: number | null
  formaPagamento: keyof typeof FORMAS_PAGAMENTO | null
  prazoCompra: keyof typeof PRAZOS_COMPRA | null
  motivacao: string | null
  temPermuta: boolean | null
  permutaDescricao: string | null
}

/* Grupo de opções em pílulas (seleção única, clicar de novo desmarca). */
function GrupoOpcoes<T extends string>({ valor, set, opcoes, rotulo }: { valor: T | null; set: (v: T | null) => void; opcoes: Record<T, string>; rotulo: string }) {
  return (
    <fieldset>
      <legend className="t-secao mb-2 text-ink-3">{rotulo}</legend>
      <div className="flex flex-wrap gap-1.5">
        {(Object.entries(opcoes) as [T, string][]).map(([k, v]) => (
          <button
            key={k}
            type="button"
            aria-pressed={valor === k}
            onClick={() => set(valor === k ? null : k)}
            className="h-10 rounded-xs border border-line px-3 text-[0.8125rem] text-ink-2 transition-colors hover:border-line-strong aria-pressed:border-champanhe aria-pressed:bg-champanhe-soft aria-pressed:text-ink-1 md:h-8"
          >
            {v}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

export function EditarQualificacao({ q }: { q: Qualif }) {
  const [aberto, setAberto] = useState(false)
  const [forma, setForma] = useState(q.formaPagamento)
  const [prazo, setPrazo] = useState(q.prazoCompra)
  const [permuta, setPermuta] = useState(q.temPermuta)
  const [estado, acao, pendente] = useActionState(async (_: string | null, form: FormData) => {
    const cap = String(form.get("capacidade") ?? "").replace(/\D/g, "")
    const r = await salvarQualificacao({
      leadId: q.leadId,
      email: String(form.get("email") ?? ""),
      capacidadeCompra: cap ? Number(cap) : null,
      formaPagamento: forma,
      prazoCompra: prazo,
      motivacao: String(form.get("motivacao") ?? "") || null,
      temPermuta: permuta,
      permutaDescricao: String(form.get("permutaDescricao") ?? "") || null,
    })
    if (!r.ok) return r.erro
    startTransition(() => setAberto(false))
    toast.success("Qualificação salva")
    return null
  }, null)

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          Editar
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Qualificação</DialogTitle>
          <DialogDescription>Vale para a pessoa, em qualquer imóvel que ela considere.</DialogDescription>
        </DialogHeader>
        <form action={acao} className="flex flex-col gap-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="q-cap">Capacidade de compra (R$)</Label>
              <Input id="q-cap" name="capacidade" inputMode="numeric" defaultValue={q.capacidadeCompra ?? ""} placeholder="3000000" />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="q-email">E-mail</Label>
              <Input id="q-email" name="email" type="email" defaultValue={q.email ?? ""} />
            </div>
          </div>
          <GrupoOpcoes rotulo="Forma de pagamento" valor={forma} set={setForma} opcoes={FORMAS_PAGAMENTO} />
          <GrupoOpcoes rotulo="Prazo de compra" valor={prazo} set={setPrazo} opcoes={PRAZOS_COMPRA} />
          <div className="flex flex-col gap-2">
            <Label htmlFor="q-mot">Motivação</Label>
            <Textarea id="q-mot" name="motivacao" defaultValue={q.motivacao ?? ""} placeholder="Mudança da família; quer escola perto." className="min-h-16" />
          </div>
          <fieldset>
            <legend className="t-secao mb-2 text-ink-3">Tem permuta?</legend>
            <div className="flex gap-1.5">
              {(
                [
                  [true, "Sim"],
                  [false, "Não"],
                ] as const
              ).map(([v, r]) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={permuta === v}
                  onClick={() => setPermuta(permuta === v ? null : v)}
                  className="h-10 w-20 rounded-xs border border-line text-sm text-ink-2 aria-pressed:border-champanhe aria-pressed:bg-champanhe-soft aria-pressed:text-ink-1 md:h-8"
                >
                  {r}
                </button>
              ))}
            </div>
            {permuta && <Textarea name="permutaDescricao" defaultValue={q.permutaDescricao ?? ""} placeholder="Apartamento 180 m² no Goiabeiras, avaliado em R$ 1,2 mi." className="mt-3 min-h-16" />}
          </fieldset>
          {estado && (
            <p role="alert" className="text-sm text-sla">
              {estado}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" variant="primary" disabled={pendente}>
              {pendente ? "Salvando…" : "Salvar qualificação"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/* ─── Atribuição (pré-venda e corretor) ───────────────────────────── */
export function Atribuicao({
  id,
  campo,
  atual,
  equipe,
  podeEditar,
}: {
  id: string
  campo: "responsavelId" | "corretorId"
  atual: { id: string; nome: string } | null
  equipe: Membro[]
  podeEditar: boolean
}) {
  const [, iniciar] = useTransition()
  const opcoes = equipe.filter((m) => (campo === "corretorId" ? m.papel !== "pre_venda" : m.papel !== "corretor"))
  const conteudo = (
    <span className="flex min-w-0 items-center gap-2.5">
      {atual ? <Avatar nome={atual.nome} tamanho="sm" /> : <UserRound className="size-6 border border-dashed border-ink-3 p-1 text-ink-3" aria-hidden />}
      <span className={cn("truncate text-sm", atual ? "text-ink-1" : "text-ink-3")}>{atual?.nome ?? "Ninguém ainda"}</span>
    </span>
  )
  if (!podeEditar) return conteudo
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="-mx-2 flex min-h-10 w-[calc(100%+1rem)] items-center justify-between rounded-sm px-2 transition-colors hover:bg-surface-1">
        {conteudo}
        <ChevronDown className="size-4 text-ink-3" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        {opcoes.map((m) => (
          <DropdownMenuItem
            key={m.id}
            onSelect={() =>
              iniciar(async () => {
                const r = await atribuir({ id, campo, usuarioId: m.id })
                if (r.ok) toast(`${m.nome.split(" ")[0]} agora é ${campo === "corretorId" ? "o corretor" : "responsável"}`)
              })
            }
          >
            <Avatar nome={m.nome} tamanho="sm" />
            {m.nome}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/* ─── Novo interesse em outro imóvel ──────────────────────────────── */
export function AdicionarInteresse({ oportunidadeId, imoveis }: { oportunidadeId: string; imoveis: { id: string; titulo: string; valor: number; capa: string | null }[] }) {
  const [aberto, setAberto] = useState(false)
  const [pendente, iniciar] = useTransition()
  const router = useRouter()
  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          <Plus aria-hidden />
          Outro imóvel
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Interesse em outro imóvel</DialogTitle>
          <DialogDescription>Abre um novo card no funil para a mesma pessoa, já em Qualificado.</DialogDescription>
        </DialogHeader>
        {imoveis.length === 0 ? (
          <p className="text-sm text-ink-3">Não há outros imóveis ativos no portfólio.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {imoveis.map((im) => (
              <li key={im.id}>
                <button
                  disabled={pendente}
                  onClick={() =>
                    iniciar(async () => {
                      const r = await adicionarInteresse(oportunidadeId, im.id)
                      if (!r.ok) return void toast.error(r.erro)
                      toast.success("Novo card criado")
                      setAberto(false)
                      router.push(`/oportunidades/${r.data!.id}`)
                    })
                  }
                  className="flex w-full items-center gap-3 rounded-sm border border-line p-2 text-left transition-colors hover:border-champanhe"
                >
                  <FotoImovel src={im.capa} alt="" className="h-12 w-16 shrink-0 rounded-xs" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink-1">{im.titulo}</span>
                    <span className="t-legenda t-valor text-ink-3">{reaisCurto(im.valor)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  )
}

/* ─── Menu de administração (LGPD) ────────────────────────────────── */
export function MenuAdmin({ leadId, nome }: { leadId: string; nome: string }) {
  const [confirmar, setConfirmar] = useState<"anonimizar" | "excluir" | null>(null)
  const [pendente, iniciar] = useTransition()
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Mais ações">
            <MoreHorizontal aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel className="t-secao text-ink-3">LGPD · só sócios</DropdownMenuLabel>
          <DropdownMenuItem onSelect={() => setConfirmar("anonimizar")}>
            <ShieldAlert aria-hidden />
            Anonimizar dados
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setConfirmar("excluir")}>
            <Trash2 aria-hidden />
            Excluir lead
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={Boolean(confirmar)} onOpenChange={(o) => !o && setConfirmar(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{confirmar === "excluir" ? "Excluir lead" : "Anonimizar lead"}</DialogTitle>
            <DialogDescription>
              {confirmar === "excluir"
                ? `Apaga ${nome}, todos os cards, tarefas e o histórico. Não dá para desfazer.`
                : `Remove nome, telefone, e-mail e o conteúdo do histórico de ${nome}. Os números do funil continuam contando. Não dá para desfazer.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmar(null)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              disabled={pendente}
              onClick={() =>
                iniciar(async () => {
                  const r = confirmar === "excluir" ? await excluirLead(leadId) : await anonimizarLead(leadId)
                  if (r && !r.ok) toast.error(r.erro)
                })
              }
            >
              {confirmar === "excluir" ? "Excluir definitivamente" : "Anonimizar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
