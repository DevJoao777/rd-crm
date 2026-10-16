"use client"

import { TZDate } from "@date-fns/tz"
import { cn } from "cn"
import { differenceInCalendarDays, format } from "date-fns"
import { ptBR } from "date-fns/locale"
import { ArrowRightLeft, CalendarCheck2, CircleDot, FileText, Mail, Phone, StickyNote } from "lucide-react"
import { useOptimistic, useRef, useState, useTransition } from "react"
import { toast } from "sonner"
import type { InteracaoTipo } from "@/db/schema"
import { INTERACAO_TIPOS } from "@/lib/domain"
import { TZ } from "@/lib/expediente"
import { hora } from "@/lib/format"
import { registrarInteracao } from "@/server/actions"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { IconeWhatsApp } from "./acoes-contato"
import { Vazio } from "./vazio"

export type ItemTimeline = {
  id: string
  tipo: InteracaoTipo
  descricao: string
  em: Date | string
  autor: { nome: string } | null
  imovel?: string | null
  pendente?: boolean
}

const ICONES: Record<InteracaoTipo, React.ComponentType<{ className?: string }>> = {
  ligacao: Phone,
  whatsapp: IconeWhatsApp,
  email: Mail,
  nota: StickyNote,
  visita: CalendarCheck2,
  proposta: FileText,
  etapa: ArrowRightLeft,
  sistema: CircleDot,
}

/* Só tipos com significado ganham cor: visita (ardósia) e proposta (champanhe). O resto é neutro. */
const COR: Partial<Record<InteracaoTipo, string>> = {
  visita: "text-visita border-visita/40",
  proposta: "text-champanhe-ink border-champanhe/50",
}

function rotuloDia(d: Date) {
  const diff = differenceInCalendarDays(new TZDate(d, TZ), new TZDate(new Date(), TZ))
  if (diff === 0) return "Hoje"
  if (diff === -1) return "Ontem"
  return format(new TZDate(d, TZ), "d 'de' MMMM", { locale: ptBR })
}

export function LinhaDoTempo({ oportunidadeId, itens, mostrarImovel }: { oportunidadeId: string; itens: ItemTimeline[]; mostrarImovel?: boolean }) {
  const [pendentes, adicionar] = useOptimistic<ItemTimeline[], ItemTimeline>([], (a, n) => [n, ...a])
  const todos = [...pendentes, ...itens]

  const grupos: { dia: string; itens: ItemTimeline[] }[] = []
  for (const it of todos) {
    const dia = rotuloDia(new Date(it.em))
    const g = grupos.at(-1)
    if (g?.dia === dia) g.itens.push(it)
    else grupos.push({ dia, itens: [it] })
  }

  return (
    <div className="flex flex-col gap-6">
      <Compositor oportunidadeId={oportunidadeId} onOtimista={adicionar} />
      {todos.length === 0 ? (
        <Vazio compacto ilustracao="historico" titulo="Sem histórico ainda" texto="Registre a primeira ligação ou mensagem para começar a linha do tempo." />
      ) : (
        <ol className="flex flex-col gap-6">
          {grupos.map((g) => (
            <li key={g.dia}>
              <h3 className="t-secao mb-3 text-ink-3">{g.dia}</h3>
              <ol className="relative flex flex-col">
                {/* trilho vertical */}
                <span className="absolute top-2 bottom-2 left-[15px] w-px bg-line" aria-hidden />
                {g.itens.map((it) => (
                  <Item key={it.id} it={it} mostrarImovel={mostrarImovel} />
                ))}
              </ol>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

function Item({ it, mostrarImovel }: { it: ItemTimeline; mostrarImovel?: boolean }) {
  const Icone = ICONES[it.tipo]
  const leve = it.tipo === "etapa" || it.tipo === "sistema"
  return (
    <li className={cn("relative flex gap-3 pb-4 last:pb-0", it.pendente && "opacity-60")}>
      <span
        className={cn(
          "relative z-10 flex size-8 shrink-0 items-center justify-center border bg-bg",
          COR[it.tipo] ?? "border-line-strong text-ink-2",
          leve && "scale-75 text-ink-3",
          it.tipo === "whatsapp" && "text-ganho",
        )}
      >
        <Icone className="size-3.5" aria-hidden />
      </span>
      <div className={cn("min-w-0 flex-1", leve ? "pt-1.5" : "pt-1")}>
        {leve ? (
          <p className="t-legenda text-ink-3">
            {it.descricao} <span className="t-valor">{hora(it.em)}</span>
            {it.autor && ` · ${it.autor.nome.split(" ")[0]}`}
          </p>
        ) : (
          <>
            <p className="flex flex-wrap items-baseline gap-x-2 t-legenda text-ink-3">
              <span className={cn("t-secao", COR[it.tipo]?.split(" ")[0] ?? "text-ink-2")}>{INTERACAO_TIPOS[it.tipo]}</span>
              <span className="t-valor">{hora(it.em)}</span>
              {it.autor && <span>· {it.autor.nome}</span>}
              {mostrarImovel && it.imovel && <span className="truncate">· {it.imovel}</span>}
            </p>
            <p className="mt-1 text-sm leading-relaxed whitespace-pre-line text-ink-1">{it.descricao}</p>
          </>
        )}
      </div>
    </li>
  )
}

const TIPOS_COMPOSITOR = [
  { id: "nota", rotulo: "Nota", placeholder: "Cliente prefere contato à noite; a esposa decide junto." },
  { id: "ligacao", rotulo: "Ligação", placeholder: "Resultado da ligação: o que foi falado e próximo passo." },
  { id: "whatsapp", rotulo: "WhatsApp", placeholder: "Resumo da conversa no WhatsApp." },
  { id: "email", rotulo: "E-mail", placeholder: "Resumo do e-mail enviado ou recebido." },
] as const

function Compositor({ oportunidadeId, onOtimista }: { oportunidadeId: string; onOtimista: (i: ItemTimeline) => void }) {
  const [tipo, setTipo] = useState<(typeof TIPOS_COMPOSITOR)[number]["id"]>("nota")
  const [texto, setTexto] = useState("")
  const [, iniciar] = useTransition()
  const ref = useRef<HTMLTextAreaElement>(null)
  const atual = TIPOS_COMPOSITOR.find((t) => t.id === tipo)!

  const enviar = () => {
    const descricao = texto.trim()
    if (!descricao) return ref.current?.focus()
    setTexto("")
    iniciar(async () => {
      onOtimista({ id: `p-${Date.now()}`, tipo, descricao, em: new Date(), autor: null, pendente: true })
      const r = await registrarInteracao({ oportunidadeId, tipo, descricao })
      if (!r.ok) {
        toast.error(r.erro)
        setTexto(descricao)
      }
    })
  }

  return (
    <div className="rounded-lg border border-line bg-surface-2 p-1 shadow-1 focus-within:border-champanhe/60">
      <div role="radiogroup" aria-label="Tipo de registro" className="flex gap-0.5 border-b border-line p-1">
        {TIPOS_COMPOSITOR.map((t) => (
          <button
            key={t.id}
            role="radio"
            aria-checked={tipo === t.id}
            onClick={() => setTipo(t.id)}
            className="h-9 rounded-xs px-3 text-[0.8125rem] text-ink-3 transition-colors aria-checked:bg-surface-1 aria-checked:font-semibold aria-checked:text-ink-1 md:h-8"
          >
            {t.rotulo}
          </button>
        ))}
      </div>
      <Textarea
        ref={ref}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === "Enter" && enviar()}
        placeholder={atual.placeholder}
        aria-label="Descrição"
        className="min-h-20 border-0 bg-transparent shadow-none focus-visible:shadow-none dark:bg-transparent"
      />
      <div className="flex items-center justify-between gap-2 p-1.5 pt-0">
        <span className="hidden t-legenda text-ink-3 md:inline">Ctrl + Enter para registrar</span>
        <Button size="sm" variant="secondary" onClick={enviar} className="ml-auto">
          Registrar {atual.rotulo.toLowerCase()}
        </Button>
      </div>
    </div>
  )
}
