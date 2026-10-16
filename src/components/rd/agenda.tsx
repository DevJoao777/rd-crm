"use client"

import { cn } from "cn"
import { CalendarX2, Check, ChevronLeft, ChevronRight, ClipboardCheck, Clock3, ExternalLink, UserRound } from "lucide-react"
import Link from "next/link"
import { useMemo, useState, useTransition } from "react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { diaDaSemana, mesDoIso, navegar, numeroDoDia, posicao, siglaDoDia, VISOES, type Visao } from "@/lib/agenda"
import { PROXIMOS_PASSOS, TEMPERATURAS, type ProximoPasso } from "@/lib/domain"
import { dataLonga, hora, primeiroNome } from "@/lib/format"
import { contextoMensagem } from "@/lib/mensagens"
import { cancelarVisita, remarcarVisita } from "@/server/acoes/visitas"
import type { VisitaAgenda } from "@/server/queries"
import { BotaoWhatsApp, type ModeloResumo } from "./acoes-contato"
import { DialogoPosVisita } from "./dialogo-pos-visita"
import { FotoImovel } from "./primitivos"
import { useAgora } from "./sla"
import { Vazio } from "./vazio"

const HORA_INI = 7
const HORA_FIM = 21
const PX_HORA = 56

type Estado = "futura" | "pendente" | "realizada" | "cancelada" | "nao_compareceu"
function estado(v: VisitaAgenda, agora: Date | null): Estado {
  if (v.status === "realizada") return "realizada"
  if (v.status === "cancelada") return "cancelada"
  if (v.status === "nao_compareceu") return "nao_compareceu"
  return agora && new Date(v.agendadaPara).getTime() < agora.getTime() - 30 * 60_000 ? "pendente" : "futura"
}
const ROTULO: Record<Estado, string> = {
  futura: "Agendada",
  pendente: "Pós-visita pendente",
  realizada: "Realizada",
  cancelada: "Cancelada",
  nao_compareceu: "Não compareceu",
}
const BORDA: Record<Estado, string> = {
  futura: "border-l-visita",
  pendente: "border-l-atencao",
  realizada: "border-l-ganho",
  cancelada: "border-l-line-strong",
  nao_compareceu: "border-l-sla",
}
/** Mesmas cores, para os traços da visão Mês no celular. */
const TRACO: Record<Estado, string> = {
  futura: "bg-visita",
  pendente: "bg-atencao",
  realizada: "bg-ganho",
  cancelada: "bg-line-strong",
  nao_compareceu: "bg-sla",
}

export function AgendaVisitas({
  visao,
  data,
  hoje,
  quem,
  dias,
  visitas,
  modelos,
  usuarioNome,
}: {
  visao: Visao
  data: string
  hoje: string
  quem: "todos" | "meus"
  dias: string[]
  visitas: VisitaAgenda[]
  modelos: ModeloResumo[]
  usuarioNome: string
}) {
  const agora = useAgora(60_000)
  const [aberta, setAberta] = useState<VisitaAgenda | null>(null)
  const porDia = useMemo(() => {
    const m = new Map<string, VisitaAgenda[]>(dias.map((d) => [d, []]))
    for (const v of visitas) m.get(posicao(v.agendadaPara).dia)?.push(v)
    return m
  }, [dias, visitas])
  const url = (p: Partial<{ visao: Visao; data: string; quem: string }>) => {
    const q = new URLSearchParams({ visao: p.visao ?? visao, data: p.data ?? data, quem: p.quem ?? quem })
    return `/agenda?${q}`
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Navegação do período, visão e filtro */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center">
          <Button asChild variant="secondary" size="icon" aria-label="Período anterior">
            <Link href={url({ data: navegar(visao, data, -1) })} prefetch={false}>
              <ChevronLeft aria-hidden />
            </Link>
          </Button>
          <Button asChild variant="secondary" className="border-x-0">
            <Link href={url({ data: hoje })} prefetch={false}>
              Hoje
            </Link>
          </Button>
          <Button asChild variant="secondary" size="icon" aria-label="Próximo período">
            <Link href={url({ data: navegar(visao, data, 1) })} prefetch={false}>
              <ChevronRight aria-hidden />
            </Link>
          </Button>
        </div>
        <nav aria-label="Visão" className="flex border border-line">
          {(Object.keys(VISOES) as Visao[]).map((v) => (
            <Link
              key={v}
              href={url({ visao: v })}
              prefetch={false}
              aria-current={v === visao ? "page" : undefined}
              className="flex h-11 items-center px-2.5 t-secao text-ink-3 transition-colors md:px-3.5 hover:text-ink-1 aria-[current=page]:bg-surface-1 aria-[current=page]:font-semibold aria-[current=page]:text-ink-1 md:h-10"
            >
              {VISOES[v]}
            </Link>
          ))}
        </nav>
        <nav aria-label="Filtro" className="ml-auto flex border border-line">
          {(
            [
              ["todos", "Todas"],
              ["meus", "Minhas"],
            ] as const
          ).map(([q, r]) => (
            <Link
              key={q}
              href={url({ quem: q })}
              prefetch={false}
              aria-current={q === quem ? "page" : undefined}
              className="flex h-11 items-center px-2.5 t-secao text-ink-3 transition-colors md:px-3.5 hover:text-ink-1 aria-[current=page]:bg-surface-1 aria-[current=page]:font-semibold aria-[current=page]:text-ink-1 md:h-10"
            >
              {r}
            </Link>
          ))}
        </nav>
      </div>

      {visao === "mes" ? (
        <GradeMes dias={dias} data={data} hoje={hoje} porDia={porDia} agora={agora} url={url} />
      ) : (
        <>
          {visao === "semana" && (
            <div className="hidden md:block">
              <GradeSemana dias={dias} hoje={hoje} porDia={porDia} agora={agora} onAbrir={setAberta} url={url} />
            </div>
          )}
          <div className={cn(visao === "semana" && "md:hidden")}>
            <ListaPorDia dias={dias} hoje={hoje} porDia={porDia} agora={agora} onAbrir={setAberta} />
          </div>
        </>
      )}

      <Dialog open={Boolean(aberta)} onOpenChange={(o) => !o && setAberta(null)}>
        <DialogContent className="sm:max-w-lg">
          {aberta && <DetalheVisita v={aberta} agora={agora} modelos={modelos} usuarioNome={usuarioNome} onFechar={() => setAberta(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  )
}

/* ─── Semana: grade de horários (desktop) ───────────────────────────── */

function colunasSobrepostas(lista: VisitaAgenda[]) {
  // Agrupa visitas que se sobrepõem e divide a largura entre elas.
  const itens = lista
    .map((v) => {
      const ini = posicao(v.agendadaPara).minutos
      return { v, ini, fim: ini + Math.max(v.duracaoMin, 45) }
    })
    .sort((a, b) => a.ini - b.ini)
  const resultado: { v: VisitaAgenda; ini: number; fim: number; col: number; cols: number }[] = []
  let grupo: typeof resultado = []
  let fimGrupo = -1
  const fechar = () => {
    const cols = Math.max(1, ...grupo.map((g) => g.col + 1))
    grupo.forEach((g) => (g.cols = cols))
    resultado.push(...grupo)
    grupo = []
  }
  for (const it of itens) {
    if (it.ini >= fimGrupo && grupo.length) fechar()
    const usadas = new Set(grupo.filter((g) => g.fim > it.ini).map((g) => g.col))
    let col = 0
    while (usadas.has(col)) col++
    grupo.push({ ...it, col, cols: 1 })
    fimGrupo = Math.max(fimGrupo, it.fim)
  }
  if (grupo.length) fechar()
  return resultado
}

function GradeSemana({
  dias,
  hoje,
  porDia,
  agora,
  onAbrir,
  url,
}: {
  dias: string[]
  hoje: string
  porDia: Map<string, VisitaAgenda[]>
  agora: Date | null
  onAbrir: (v: VisitaAgenda) => void
  url: (p: { visao?: Visao; data?: string }) => string
}) {
  const horas = Array.from({ length: HORA_FIM - HORA_INI }, (_, i) => HORA_INI + i)
  const altura = (HORA_FIM - HORA_INI) * PX_HORA
  const agoraPos = agora ? posicao(agora) : null
  return (
    <div className="border border-line">
      <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] border-b border-line">
        <span />
        {dias.map((d) => (
          <Link
            key={d}
            href={url({ visao: "dia", data: d })}
            prefetch={false}
            className={cn("flex flex-col items-center gap-0.5 border-l border-line py-2.5 transition-colors hover:bg-surface-1", d === hoje && "text-ink-1")}
          >
            <span className="t-secao text-ink-3">{diaDaSemana(d)}</span>
            <span className={cn("t-valor text-lg leading-none", d === hoje ? "border-b border-champanhe pb-0.5 text-ink-1" : "text-ink-2")}>{numeroDoDia(d)}</span>
          </Link>
        ))}
      </div>
      <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))]" style={{ height: altura }}>
        <div className="relative">
          {horas.map((h) => (
            <span key={h} className="absolute right-2 -translate-y-1/2 t-legenda t-valor text-ink-3" style={{ top: (h - HORA_INI) * PX_HORA }}>
              {h > HORA_INI && `${String(h).padStart(2, "0")}h`}
            </span>
          ))}
        </div>
        {dias.map((d) => (
          <div
            key={d}
            className={cn("relative border-l border-line", d === hoje && "bg-surface-1")}
            style={{ backgroundImage: `repeating-linear-gradient(to bottom, var(--line) 0, var(--line) 1px, transparent 1px, transparent ${PX_HORA}px)` }}
          >
            {d === hoje && agoraPos && agoraPos.minutos >= HORA_INI * 60 && agoraPos.minutos <= HORA_FIM * 60 && (
              <span className="pointer-events-none absolute inset-x-0 z-20 h-px bg-champanhe" style={{ top: ((agoraPos.minutos - HORA_INI * 60) / 60) * PX_HORA }} aria-hidden>
                <span className="absolute -top-[3px] -left-[3px] size-[7px] bg-champanhe" />
              </span>
            )}
            {colunasSobrepostas(porDia.get(d) ?? []).map(({ v, ini, fim, col, cols }) => {
              const e = estado(v, agora)
              const topo = Math.max(0, ((ini - HORA_INI * 60) / 60) * PX_HORA)
              const alto = Math.max(36, (Math.min(fim, HORA_FIM * 60) - Math.max(ini, HORA_INI * 60)) / 60 * PX_HORA - 2)
              return (
                <button
                  key={v.id}
                  onClick={() => onAbrir(v)}
                  className={cn(
                    "absolute z-10 flex flex-col overflow-hidden border border-l-2 border-line bg-surface-2 px-1.5 py-1 text-left transition-colors hover:border-line-strong focus-visible:z-30",
                    BORDA[e],
                    (e === "cancelada" || e === "nao_compareceu") && "opacity-60",
                  )}
                  style={{ top: topo + 1, height: alto, left: `calc(${(col / cols) * 100}% + 2px)`, width: `calc(${100 / cols}% - 4px)` }}
                  aria-label={`${hora(v.agendadaPara)} ${v.lead.nome}, ${v.imovel.titulo}, ${ROTULO[e]}`}
                >
                  <span className={cn("t-legenda t-valor", e === "pendente" ? "text-atencao" : "text-ink-2")}>{hora(v.agendadaPara)}</span>
                  <span className={cn("truncate text-[0.8125rem] font-semibold text-ink-1", e === "cancelada" && "line-through")}>{primeiroNome(v.lead.nome)}</span>
                  {alto > 52 && <span className="truncate t-legenda text-ink-3">{v.imovel.condominio ?? v.imovel.titulo}</span>}
                </button>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

/* ─── Dia e semana no celular: lista com foto ───────────────────────── */

function ListaPorDia({
  dias,
  hoje,
  porDia,
  agora,
  onAbrir,
}: {
  dias: string[]
  hoje: string
  porDia: Map<string, VisitaAgenda[]>
  agora: Date | null
  onAbrir: (v: VisitaAgenda) => void
}) {
  const total = dias.reduce((s, d) => s + (porDia.get(d)?.length ?? 0), 0)
  if (total === 0)
    return (
      <Vazio
        ilustracao="imoveis"
        titulo={dias.length === 1 ? "Nenhuma visita neste dia" : "Nenhuma visita nesta semana"}
        texto="Visitas agendadas pela ficha do lead ou pelo botão Agendar visita aparecem aqui."
      />
    )
  return (
    <div className="flex flex-col gap-8">
      {dias.map((d) => {
        const lista = porDia.get(d) ?? []
        if (!lista.length && dias.length > 1) return null
        return (
          <section key={d} aria-label={dataLonga(`${d}T12:00:00-04:00`)} className="flex flex-col gap-2">
            {dias.length > 1 && (
              <h2 className="flex items-baseline gap-2 border-b border-line pb-2">
                <span className={cn("t-rotulo", d === hoje ? "text-champanhe-ink" : "text-ink-3")}>{d === hoje ? "Hoje" : diaDaSemana(d, false)}</span>
                <span className="t-legenda t-valor text-ink-3">
                  {String(numeroDoDia(d)).padStart(2, "0")}/{String(mesDoIso(d)).padStart(2, "0")}
                </span>
              </h2>
            )}
            <ul className="flex flex-col gap-2">
              {lista.map((v) => {
                const e = estado(v, agora)
                return (
                  <li key={v.id}>
                    <button onClick={() => onAbrir(v)} className={cn("flex w-full items-stretch gap-3 border border-l-2 border-line bg-surface-2 p-2 text-left transition-colors hover:border-line-strong", BORDA[e])}>
                      <span className="flex w-14 shrink-0 flex-col items-center justify-center border-r border-line pr-2">
                        <span className={cn("t-valor text-lg leading-tight", e === "pendente" ? "text-atencao" : "text-ink-1")}>{hora(v.agendadaPara)}</span>
                        <span className="t-legenda text-ink-3">{v.duracaoMin} min</span>
                      </span>
                      <FotoImovel src={v.imovel.capa} alt="" className="hidden h-14 w-20 shrink-0 sm:block" />
                      <span className="min-w-0 flex-1">
                        <span className={cn("block truncate text-[0.9375rem] font-semibold text-ink-1", e === "cancelada" && "line-through opacity-60")}>{v.lead.nome}</span>
                        <span className="block truncate t-legenda text-ink-3">
                          {v.imovel.titulo}
                          {v.conduzidaPor && ` · com ${primeiroNome(v.conduzidaPor.nome)}`}
                        </span>
                        <span className={cn("mt-1 block t-secao text-[0.625rem]", e === "pendente" ? "text-atencao" : e === "realizada" ? "text-ganho" : e === "nao_compareceu" ? "text-sla" : "text-ink-3")}>
                          {ROTULO[e]}
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

/* ─── Mês ───────────────────────────────────────────────────────────── */

function GradeMes({
  dias,
  data,
  hoje,
  porDia,
  agora,
  url,
}: {
  dias: string[]
  data: string
  hoje: string
  porDia: Map<string, VisitaAgenda[]>
  agora: Date | null
  url: (p: { visao?: Visao; data?: string }) => string
}) {
  const mes = mesDoIso(data)
  return (
    <div className="border border-line">
      <div className="grid grid-cols-7 border-b border-line">
        {dias.slice(0, 7).map((d) => (
          <span key={d} className="py-2 text-center t-secao text-ink-3">
            <span className="lg:hidden">{siglaDoDia(d)}</span>
            <span className="hidden lg:inline">{diaDaSemana(d)}</span>
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {dias.map((d, i) => {
          const lista = porDia.get(d) ?? []
          const fora = mesDoIso(d) !== mes
          return (
            <Link
              key={d}
              href={url({ visao: "dia", data: d })}
              prefetch={false}
              className={cn(
                "flex min-h-16 flex-col gap-1 border-line p-1.5 transition-colors hover:bg-surface-1 md:min-h-28",
                i % 7 !== 0 && "border-l",
                i >= 7 && "border-t",
                fora && "opacity-40",
              )}
              aria-label={`${numeroDoDia(d)}: ${lista.length} visita${lista.length === 1 ? "" : "s"}`}
            >
              <span className={cn("self-start t-valor text-sm", d === hoje ? "border-b border-champanhe text-ink-1" : "text-ink-2")}>{numeroDoDia(d)}</span>
              {/* Celular: um traço por visita. Desktop: horário e primeiro nome. */}
              <span className="flex flex-wrap gap-0.5 md:hidden">
                {lista.map((v) => (
                  <span key={v.id} className={cn("h-1 w-3", TRACO[estado(v, agora)])} />
                ))}
              </span>
              <span className="hidden flex-col gap-0.5 md:flex">
                {lista.slice(0, 3).map((v) => (
                  <span key={v.id} className={cn("truncate border-l-2 pl-1 t-legenda text-ink-2", BORDA[estado(v, agora)])}>
                    <span className="t-valor">{hora(v.agendadaPara)}</span> {primeiroNome(v.lead.nome)}
                  </span>
                ))}
                {lista.length > 3 && <span className="t-legenda text-ink-3">+{lista.length - 3}</span>}
              </span>
            </Link>
          )
        })}
      </div>
    </div>
  )
}

/* ─── Detalhe da visita ─────────────────────────────────────────────── */

function DetalheVisita({ v, agora, modelos, usuarioNome, onFechar }: { v: VisitaAgenda; agora: Date | null; modelos: ModeloResumo[]; usuarioNome: string; onFechar: () => void }) {
  const e = estado(v, agora)
  const [modo, setModo] = useState<"ver" | "remarcar" | "cancelar">("ver")
  const [pendente, iniciar] = useTransition()
  const [motivo, setMotivo] = useState("")
  const pos = posicao(v.agendadaPara)
  const contexto = contextoMensagem({ lead: v.lead, imovel: v.imovel, usuario: { nome: usuarioNome }, visita: { data: dataLonga(v.agendadaPara), hora: hora(v.agendadaPara) } })
  const comecou = agora ? new Date(v.agendadaPara).getTime() <= agora.getTime() : false

  const remarcar = (form: FormData) =>
    iniciar(async () => {
      const r = await remarcarVisita({ visitaId: v.id, data: String(form.get("data")), hora: String(form.get("hora")) })
      if (!r.ok) return void toast.error(r.erro)
      toast.success("Visita remarcada")
      onFechar()
    })
  const cancelar = () =>
    iniciar(async () => {
      const r = await cancelarVisita(v.id, motivo)
      if (!r.ok) return void toast.error(r.erro)
      toast("Visita cancelada")
      onFechar()
    })

  return (
    <>
      <FotoImovel src={v.imovel.capa} alt={v.imovel.titulo} className="-mx-5 -mt-6 aspect-[16/7] sm:-mx-6" />
      <DialogHeader>
        <Badge variant={e === "pendente" ? "atencao" : e === "realizada" ? "ganho" : e === "nao_compareceu" ? "sla" : e === "cancelada" ? "perdido" : "visita"} className="mb-1">
          {ROTULO[e]}
        </Badge>
        <DialogTitle>{v.lead.nome}</DialogTitle>
        <DialogDescription>
          {v.imovel.titulo} · {v.imovel.codigo}
        </DialogDescription>
      </DialogHeader>

      <dl className="grid grid-cols-[20px_1fr] gap-x-3 gap-y-2.5 text-sm">
        <Clock3 className="mt-0.5 size-4 text-ink-3" aria-hidden />
        <dd className="text-ink-1">
          <span className="first-letter:uppercase">{dataLonga(v.agendadaPara)}</span>, <span className="t-valor">{hora(v.agendadaPara)}</span>
          <span className="text-ink-3"> · {v.duracaoMin} min</span>
        </dd>
        <UserRound className="mt-0.5 size-4 text-ink-3" aria-hidden />
        <dd className="text-ink-1">{v.conduzidaPor ? `Conduz: ${v.conduzidaPor.nome}` : "Sem corretor definido"}</dd>
        {v.observacoes && (
          <>
            <span />
            <dd className="text-ink-2">{v.observacoes}</dd>
          </>
        )}
        {e === "realizada" && (
          <>
            <Check className="mt-0.5 size-4 text-ganho" aria-hidden />
            <dd className="text-ink-2">
              {v.temperatura && `Saiu ${TEMPERATURAS[v.temperatura].toLowerCase()}. `}
              {v.proximoPasso && `Próximo passo: ${PROXIMOS_PASSOS[v.proximoPasso as ProximoPasso]?.toLowerCase()}. `}
              {v.feedback}
            </dd>
          </>
        )}
      </dl>

      {modo === "remarcar" && (
        <form action={remarcar} className="flex flex-col gap-4 border-t border-line pt-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="rem-data">Nova data</Label>
              <Input id="rem-data" name="data" type="date" required defaultValue={pos.dia} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="rem-hora">Hora</Label>
              <Input id="rem-hora" name="hora" type="time" required step={900} defaultValue={hora(v.agendadaPara)} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setModo("ver")}>
              Voltar
            </Button>
            <Button type="submit" variant="primary" disabled={pendente}>
              Remarcar
            </Button>
          </div>
        </form>
      )}

      {modo === "cancelar" && (
        <div className="flex flex-col gap-3 border-t border-line pt-4">
          <Label htmlFor="cancel-motivo">Motivo (opcional)</Label>
          <Textarea id="cancel-motivo" value={motivo} onChange={(ev) => setMotivo(ev.target.value)} placeholder="Cliente viajou; vai reagendar na volta." className="min-h-16" />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setModo("ver")}>
              Voltar
            </Button>
            <Button variant="danger" onClick={cancelar} disabled={pendente}>
              <CalendarX2 aria-hidden /> Cancelar visita
            </Button>
          </div>
        </div>
      )}

      {modo === "ver" && (
        <DialogFooter className="flex-wrap">
          <Button asChild variant="ghost">
            <Link href={`/oportunidades/${v.oportunidadeId}`}>
              <ExternalLink aria-hidden /> Abrir lead
            </Link>
          </Button>
          {(e === "futura" || e === "pendente" || e === "nao_compareceu") && (
            <Button variant="secondary" onClick={() => setModo("remarcar")}>
              Remarcar
            </Button>
          )}
          {e === "futura" && (
            <>
              <Button variant="secondary" onClick={() => setModo("cancelar")}>
                Cancelar
              </Button>
              <BotaoWhatsApp
                oportunidadeId={v.oportunidadeId}
                telefone={v.lead.telefone}
                modelos={modelos}
                contexto={contexto}
                etapa="visita_agendada"
                rotulo="Confirmar"
              />
            </>
          )}
          {(e === "pendente" || (e === "futura" && comecou)) && (
            <DialogoPosVisita
              visita={{ id: v.id, agendadaPara: v.agendadaPara, lead: v.lead.nome, imovel: v.imovel.titulo }}
              onConcluido={onFechar}
              gatilho={
                <Button variant="primary">
                  <ClipboardCheck aria-hidden /> Registrar pós-visita
                </Button>
              }
            />
          )}
        </DialogFooter>
      )}
    </>
  )
}
