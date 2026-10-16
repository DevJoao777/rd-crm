"use client"

import { cn } from "cn"
import { Check } from "lucide-react"
import Link from "next/link"
import { useOptimistic, useTransition } from "react"
import { toast } from "sonner"
import { quando } from "@/lib/format"
import { concluirTarefa } from "@/server/actions"
import type { TarefaItem as Tarefa } from "@/server/queries"
import { FotoImovel } from "./primitivos"

/*
 * Item de tarefa: círculo grande (44px de toque) que se preenche em champanhe
 * ao concluir, título riscado e toast com "Desfazer".
 */
export function TarefaItem({ t, estado }: { t: Tarefa; estado: "atrasada" | "hoje" | "proxima" | "concluida" }) {
  const [feita, setFeita] = useOptimistic(Boolean(t.concluidaEm))
  const [, iniciar] = useTransition()

  const alternar = () => {
    const nova = !feita
    iniciar(async () => {
      setFeita(nova)
      const r = await concluirTarefa(t.id, nova)
      if (!r.ok) return void toast.error(r.erro)
      if (nova)
        toast("Tarefa concluída", {
          description: t.titulo,
          action: { label: "Desfazer", onClick: () => void concluirTarefa(t.id, false) },
        })
    })
  }

  return (
    <li
      className={cn(
        "group relative flex items-center gap-3 border-b border-line py-2 pr-1 last:border-b-0 md:gap-4",
        estado === "atrasada" && !feita && "before:absolute before:inset-y-3 before:-left-3 before:w-0.5 before:bg-sla md:before:-left-4",
      )}
    >
      <button
        type="button"
        onClick={alternar}
        aria-pressed={feita}
        aria-label={feita ? `Reabrir: ${t.titulo}` : `Concluir: ${t.titulo}`}
        className="-m-1.5 flex size-11 shrink-0 items-center justify-center"
      >
        <span
          className={cn(
            "flex size-5 items-center justify-center border transition-all duration-200",
            feita ? "animate-concluir border-champanhe bg-champanhe text-grafite" : "border-ink-3 group-hover:border-champanhe",
            estado === "atrasada" && !feita && "border-sla",
          )}
        >
          <Check className={cn("size-3.5 transition-opacity", feita ? "opacity-100" : "opacity-0")} strokeWidth={2.5} aria-hidden />
        </span>
      </button>

      <div className="min-w-0 flex-1">
        <p className={cn("truncate text-[0.9375rem] font-medium transition-colors duration-200 md:text-sm", feita ? "text-ink-3 line-through decoration-ink-3/60" : "text-ink-1")}>
          {t.titulo}
        </p>
        <p className="mt-0.5 flex items-center gap-1.5 truncate t-legenda text-ink-3">
          <span className={cn("t-valor", estado === "atrasada" && !feita && "text-sla")}>{quando(t.venceEm)}</span>
          {t.origem !== "manual" && (
            <span className="t-secao text-[0.625rem]" title="Criada automaticamente pela cadência da etapa ou pela visita">
              · Automática
            </span>
          )}
          {t.lead?.nome && (
            <>
              <span aria-hidden>·</span>
              {t.oportunidade?.id ? (
                <Link href={`/oportunidades/${t.oportunidade.id}`} className="truncate text-ink-2 underline-offset-2 hover:underline">
                  {t.lead.nome}
                </Link>
              ) : (
                <span className="truncate">{t.lead.nome}</span>
              )}
            </>
          )}
        </p>
      </div>

      {t.imovel?.capa && <FotoImovel src={t.imovel.capa} alt={t.imovel.titulo ?? ""} className="hidden h-10 w-14 shrink-0 rounded-xs sm:block" />}
    </li>
  )
}
