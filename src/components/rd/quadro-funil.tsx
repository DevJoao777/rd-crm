"use client"

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core"
import { cn } from "cn"
import { ArrowRightLeft, Search } from "lucide-react"
import { startTransition, useMemo, useOptimistic, useRef, useState } from "react"
import { toast } from "sonner"
import type { Etapa } from "@/db/schema"
import { ETAPAS, ETAPAS_ATIVAS, ETAPAS_SAIDA, nomeEtapa } from "@/lib/domain"
import { estadoSla } from "@/lib/expediente"
import { reaisCurto } from "@/lib/format"
import { moverEtapa } from "@/server/actions"
import type { CardFunil } from "@/server/queries"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { CardOportunidade } from "./card-oportunidade"
import { DialogoPerda } from "./dialogo-perda"
import { useAgora } from "./sla"
import { Vazio } from "./vazio"

type Filtro = "todos" | "meus" | "sem_dono" | "a_definir"

export function QuadroFunil({
  cards,
  motivos,
  usuarioId,
}: {
  cards: CardFunil[]
  motivos: { id: string; nome: string }[]
  usuarioId: string
}) {
  const [otimistas, mover] = useOptimistic(cards, (atual, a: { id: string; para: Etapa }) =>
    atual.map((c) => (c.id === a.id ? { ...c, etapa: a.para, etapaDesde: new Date() } : c)),
  )
  const [arrastando, setArrastando] = useState<CardFunil | null>(null)
  const [perda, setPerda] = useState<CardFunil | null>(null)
  const [busca, setBusca] = useState("")
  const [filtro, setFiltro] = useState<Filtro>("todos")
  const trilho = useRef<HTMLDivElement>(null)

  const sensores = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 280, tolerance: 6 } }),
    useSensor(KeyboardSensor),
  )

  const visiveis = useMemo(() => {
    const t = busca.trim().toLowerCase()
    return otimistas.filter(
      (c) =>
        (!t || c.lead.nome.toLowerCase().includes(t) || (c.imovel?.titulo ?? "").toLowerCase().includes(t)) &&
        (filtro === "todos" ||
          (filtro === "meus" ? c.responsavel?.id === usuarioId : filtro === "sem_dono" ? !c.responsavel : !c.imovel)),
    )
  }, [otimistas, busca, filtro, usuarioId])

  const porEtapa = useMemo(() => {
    const m = new Map<Etapa, CardFunil[]>(ETAPAS.map((e) => [e.id, []]))
    for (const c of visiveis) m.get(c.etapa)!.push(c)
    return m
  }, [visiveis])

  const executar = (c: CardFunil, para: Etapa, motivoPerda?: string) => {
    if (c.etapa === para) return
    startTransition(async () => {
      mover({ id: c.id, para })
      const r = await moverEtapa({ id: c.id, para, motivoPerda })
      if (!r.ok) toast.error(r.erro)
      else toast(`${c.lead.nome} → ${nomeEtapa(para)}`)
    })
  }

  const pedirMover = (c: CardFunil, para: Etapa) => (para === "perdido" ? setPerda(c) : executar(c, para))

  const aoSoltar = (e: DragEndEvent) => {
    setArrastando(null)
    const c = otimistas.find((x) => x.id === e.active.id)
    const para = e.over?.id as Etapa | undefined
    if (c && para) pedirMover(c, para)
  }

  const irPara = (etapa: Etapa) => {
    trilho.current?.querySelector(`[data-coluna="${etapa}"]`)?.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" })
  }

  const ativos = otimistas.filter((c) => ETAPAS_ATIVAS.includes(c.etapa))
  const semContato = otimistas.filter((c) => c.etapa === "novo" && !c.primeiroContatoEm).length

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Barra de filtros */}
      <div className="flex flex-wrap items-center gap-2 px-4 md:px-10">
        <div className="relative w-full sm:w-auto sm:min-w-0 sm:max-w-xs sm:flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
          <Input data-busca value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar lead ou imóvel" className="pl-9" aria-label="Buscar no funil" />
        </div>
        <div role="radiogroup" aria-label="Filtrar cards" className="flex rounded-sm border border-line p-0.5">
          {(
            [
              ["todos", "Todos"],
              ["meus", "Meus"],
              ["sem_dono", "Sem dono"],
              ...(otimistas.some((c) => !c.imovel) ? ([["a_definir", "A definir"]] as const) : []),
            ] as const
          ).map(([v, r]) => (
            <button
              key={v}
              role="radio"
              aria-checked={filtro === v}
              onClick={() => setFiltro(v)}
              className="h-10 rounded-xs px-3 text-sm text-ink-3 transition-colors aria-checked:bg-surface-2 aria-checked:font-semibold aria-checked:text-ink-1 md:h-8"
            >
              {r}
            </button>
          ))}
        </div>
        <p className="ml-auto hidden t-legenda text-ink-3 lg:block">
          <span className="t-valor text-ink-1">{ativos.length}</span> ativas ·{" "}
          <span className="t-valor text-ink-1">{reaisCurto(ativos.reduce((s, c) => s + (c.imovel?.valor ?? 0), 0))}</span> em VGV
          {semContato > 0 && (
            <>
              {" "}
              · <span className="t-valor text-sla">{semContato}</span> sem contato
            </>
          )}
        </p>
      </div>

      {/* Atalhos de coluna (celular) */}
      <nav aria-label="Etapas" className="mt-3 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:hidden">
        {[...ETAPAS_ATIVAS, ...ETAPAS_SAIDA].map((e) => (
          <button
            key={e}
            onClick={() => irPara(e)}
            className="flex h-9 shrink-0 items-center gap-1.5 rounded-xs border border-line px-2.5 t-legenda text-ink-2 active:bg-surface-1"
          >
            {nomeEtapa(e)}
            <span className="t-valor text-ink-3">{porEtapa.get(e)!.length}</span>
          </button>
        ))}
      </nav>

      <DndContext
        id="quadro-funil"
        sensors={sensores}
        onDragStart={(e: DragStartEvent) => setArrastando(otimistas.find((c) => c.id === e.active.id) ?? null)}
        onDragEnd={aoSoltar}
        onDragCancel={() => setArrastando(null)}
        accessibility={{
          screenReaderInstructions: { draggable: "Pressione espaço para pegar o card, setas para mover e espaço para soltar." },
        }}
      >
        <div
          ref={trilho}
          className="mt-4 flex min-h-0 flex-1 snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-6 [scrollbar-color:var(--line-strong)_transparent] md:snap-none md:gap-4 md:px-10"
        >
          {ETAPAS_ATIVAS.map((e) => (
            <Coluna key={e} etapa={e} cards={porEtapa.get(e)!} onMover={pedirMover} />
          ))}
          <div className="flex shrink-0 snap-start flex-col gap-3 md:w-[248px]">
            {ETAPAS_SAIDA.map((e) => (
              <Coluna key={e} etapa={e} cards={porEtapa.get(e)!} onMover={pedirMover} saida />
            ))}
          </div>
        </div>
        <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" }}>
          {arrastando ? (
            <div className="w-[280px]">
              <CardOportunidade c={arrastando} arrastando />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      <DialogoPerda
        aberto={Boolean(perda)}
        nome={perda?.lead.nome}
        motivos={motivos}
        onCancelar={() => setPerda(null)}
        onConfirmar={(motivo) => {
          if (perda) executar(perda, "perdido", motivo)
          setPerda(null)
        }}
      />
    </div>
  )
}

function Coluna({
  etapa,
  cards,
  onMover,
  saida,
}: {
  etapa: Etapa
  cards: CardFunil[]
  onMover: (c: CardFunil, para: Etapa) => void
  saida?: boolean
}) {
  const { setNodeRef, isOver, active } = useDroppable({ id: etapa })
  const agora = useAgora(15_000)
  const soma = cards.reduce((s, c) => s + (c.imovel?.valor ?? 0), 0)
  const estourados =
    etapa === "novo" && agora
      ? cards.filter((c) => !c.primeiroContatoEm && estadoSla(new Date(c.entrouEm), null, agora).tipo === "estourado").length
      : 0

  return (
    <section
      ref={setNodeRef}
      data-coluna={etapa}
      aria-label={`${nomeEtapa(etapa)}, ${cards.length} cards`}
      className={cn(
        "flex shrink-0 snap-start flex-col rounded-lg transition-colors duration-150",
        saida ? "w-[86vw] sm:w-[248px] md:w-full" : "w-[86vw] sm:w-[300px] md:w-[288px]",
        saida ? "bg-transparent" : "bg-surface-1",
        active && "outline outline-1 -outline-offset-1 outline-line",
        isOver && "bg-champanhe-soft outline-champanhe",
        etapa === "ganho" && isOver && "bg-ganho-soft outline-ganho",
        etapa === "perdido" && isOver && "bg-sla-soft outline-sla",
      )}
    >
      <header className={cn("flex items-baseline justify-between gap-2 px-3 pt-3 pb-2", saida && "border-t border-line px-1")}>
        <h2 className={cn("t-secao", etapa === "ganho" ? "text-ganho" : etapa === "perdido" ? "text-perdido" : "text-ink-2")}>
          {nomeEtapa(etapa)} <span className="t-valor ml-1 text-ink-3">{cards.length}</span>
        </h2>
        <span className="flex items-baseline gap-2">
          {estourados > 0 && <span className="t-legenda t-valor text-sla">{estourados} fora do SLA</span>}
          {!saida && cards.length > 0 && <span className="t-legenda t-valor text-ink-3">{reaisCurto(soma)}</span>}
        </span>
      </header>
      <div className={cn("flex flex-col gap-2", saida ? "px-0 pb-1" : "min-h-24 px-2 pb-2")}>
        {cards.length === 0 && !saida && (
          <div className="flex h-20 items-center justify-center rounded-sm border border-dashed border-line t-legenda text-ink-3">Solte um card aqui</div>
        )}
        {cards.length === 0 && saida && <div className="flex h-12 items-center justify-center rounded-sm border border-dashed border-line t-legenda text-ink-3">Solte aqui</div>}
        {cards.map((c) => (
          <Arrastavel key={c.id} c={c} compacto={saida} onMover={onMover} />
        ))}
      </div>
    </section>
  )
}

function Arrastavel({ c, compacto, onMover }: { c: CardFunil; compacto?: boolean; onMover: (c: CardFunil, para: Etapa) => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: c.id })
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={cn("touch-manipulation rounded-lg outline-none focus-visible:outline-2 focus-visible:outline-champanhe", isDragging && "opacity-30")}
    >
      <CardOportunidade c={c} compacto={compacto} acoes={<MenuMover c={c} onMover={onMover} />} />
    </div>
  )
}

/* No celular, mover pelo menu é mais confiável que arrastar. */
function MenuMover({ c, onMover }: { c: CardFunil; onMover: (c: CardFunil, para: Etapa) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" onPointerDown={(e) => e.stopPropagation()}>
          <ArrowRightLeft aria-hidden />
          Mover para
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="t-secao text-ink-3">Mover {c.lead.nome.split(" ")[0]} para</DropdownMenuLabel>
        {ETAPAS.filter((e) => e.id !== c.etapa).map((e) => (
          <DropdownMenuItem key={e.id} onSelect={() => onMover(c, e.id)} className={cn(e.id === "perdido" && "text-sla", e.id === "ganho" && "text-ganho")}>
            {e.nome}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function FunilVazio() {
  return <Vazio ilustracao="funil" titulo="O funil está vazio" texto="Cadastre o primeiro lead ou conecte o formulário do Meta para começar." />
}
