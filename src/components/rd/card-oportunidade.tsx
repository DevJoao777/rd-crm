"use client"

import { cn } from "cn"
import { AlertCircle, CalendarClock, ClipboardCheck, Clock3, HelpCircle } from "lucide-react"
import Link from "next/link"
import type { CardFunil } from "@/server/queries"
import { estadoSla } from "@/lib/expediente"
import { duracaoCurta, quando } from "@/lib/format"
import { Avatar, FotoImovel, TemperaturaTag, Valor } from "./primitivos"
import { CronometroSla, useAgora } from "./sla"

/*
 * Card do Kanban — leitura em 2 segundos:
 *   linha 1: nome + o sinal mais urgente (SLA › pós-visita pendente › visita hoje › tempo na etapa)
 *   linha 2: imóvel (ou "Imóvel a definir", quando o lead chegou sem pista do imóvel)
 *   linha 3: valor · temperatura · tarefa atrasada · responsável
 * A borda esquerda na cor de erro só aparece quando o SLA estourou.
 */
export function CardOportunidade({
  c,
  arrastando,
  compacto,
  acoes,
}: {
  c: CardFunil
  arrastando?: boolean
  compacto?: boolean
  acoes?: React.ReactNode
}) {
  const agora = useAgora(15_000)
  const semContato = c.etapa === "novo" && !c.primeiroContatoEm
  const sla = semContato && agora ? estadoSla(new Date(c.entrouEm), null, agora) : null
  const estourado = sla?.tipo === "estourado"
  const visitaHoje =
    c.proximaVisita && agora && new Date(c.proximaVisita).toDateString() === agora.toDateString() ? c.proximaVisita : null

  return (
    <article
      className={cn(
        "group/card relative border border-line bg-surface-2 transition-[border-color,transform] duration-200",
        "hover:border-line-strong",
        estourado && "border-l-2 border-l-sla",
        arrastando && "rotate-[1.5deg] border-champanhe",
        compacto ? "p-2.5" : "p-2.5 pr-3",
      )}
    >
      <Link href={`/oportunidades/${c.id}`} prefetch={false} className="absolute inset-0 z-0" aria-label={`Abrir ${c.lead.nome}`} draggable={false} />
      <div className="pointer-events-none relative z-10 flex gap-3">
        {!compacto &&
          (c.imovel ? (
            <FotoImovel src={c.imovel.capa} alt="" className="size-16 shrink-0" />
          ) : (
            <span className="flex size-16 shrink-0 items-center justify-center border border-dashed border-line-strong text-ink-3" title="Imóvel a definir">
              <HelpCircle className="size-5" aria-hidden />
            </span>
          ))}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className={cn("truncate font-semibold leading-tight text-ink-1", compacto ? "text-sm" : "text-[0.9375rem]")}>{c.lead.nome}</h3>
            <span className="shrink-0 pt-0.5">
              {semContato ? (
                <CronometroSla entrouEm={c.entrouEm} primeiroContatoEm={null} />
              ) : c.posVisitaPendente ? (
                <span className="inline-flex items-center gap-1 t-legenda font-semibold text-atencao" title="A visita já aconteceu: registre o pós-visita">
                  <ClipboardCheck className="size-3.5" aria-hidden />
                  Pós-visita
                </span>
              ) : visitaHoje ? (
                <span className="inline-flex items-center gap-1 t-legenda font-semibold text-visita">
                  <CalendarClock className="size-3.5" aria-hidden />
                  {quando(visitaHoje)}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 t-legenda text-ink-3" title="Tempo nesta etapa">
                  <Clock3 className="size-3" aria-hidden />
                  {agora ? duracaoCurta(c.etapaDesde, agora) : "—"}
                </span>
              )}
            </span>
          </div>
          <p className={cn("mt-0.5 truncate t-legenda", c.imovel ? "text-ink-3" : "text-atencao")}>
            {c.etapa === "perdido" && c.motivoPerda ? c.motivoPerda : c.imovel ? (c.imovel.condominio ?? c.imovel.titulo) : "Imóvel a definir"}
          </p>
          <div className="mt-2 flex items-center gap-2">
            {c.imovel ? <Valor v={c.imovel.valor} curto className="text-[0.8125rem] text-ink-1" /> : <span className="text-[0.8125rem] text-ink-3">—</span>}
            <TemperaturaTag t={c.temperatura} compacto />
            <span className="ml-auto flex items-center gap-1.5">
              {c.tarefaAtrasada && <AlertCircle className="size-4 text-sla" aria-label="Tarefa atrasada" />}
              {c.responsavel ? (
                <Avatar nome={c.responsavel.nome} tamanho="sm" />
              ) : (
                <span className="flex size-6 items-center justify-center border border-dashed border-ink-3 t-legenda text-ink-3" title="Sem responsável">
                  ?
                </span>
              )}
            </span>
          </div>
        </div>
      </div>
      {acoes && <div className="relative z-20 mt-2 flex justify-end border-t border-line pt-2 md:hidden">{acoes}</div>}
    </article>
  )
}
