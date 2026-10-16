"use client"

import { cn } from "cn"
import { AlertTriangle, ChevronDown, Mail, Phone } from "lucide-react"
import { useTransition } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { Etapa } from "@/db/schema"
import { nomeEtapa } from "@/lib/domain"
import { preencherModelo, variaveisVazias, type ContextoMensagem } from "@/lib/mensagens"
import { assumirLead, registrarInteracao } from "@/server/actions"

export type ModeloResumo = { id: string; nome: string; canal: "whatsapp" | "email"; etapa: Etapa | null; assunto: string | null; corpo: string }

export function IconeWhatsApp({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("size-4", className)} fill="currentColor" aria-hidden>
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2Zm.01 18.15h-.01a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.23 8.23 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24 2.2 0 4.27.86 5.83 2.42a8.18 8.18 0 0 1 2.41 5.83c0 4.54-3.7 8.23-8.24 8.23Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.16.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.13-.15.17-.25.25-.42.08-.17.04-.31-.02-.43-.06-.13-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.22-.16-.47-.28Z" />
    </svg>
  )
}

/** O modelo sugerido para a etapa (ou o primeiro da lista). */
function modeloDaEtapa(modelos: ModeloResumo[], etapa?: Etapa) {
  return modelos.find((m) => m.etapa === etapa) ?? (etapa === "novo" ? modelos.find((m) => m.etapa === "novo") : modelos.find((m) => m.etapa === "primeiro_contato")) ?? modelos[0]
}

/**
 * Abre o WhatsApp com a mensagem pronta e registra a interação (para o SLA se for o primeiro contato).
 * Com `modelos`, o toque principal usa o modelo da etapa e a seta abre a lista de modelos.
 */
export function BotaoWhatsApp({
  oportunidadeId,
  telefone,
  mensagem,
  modelos = [],
  contexto = {},
  etapa,
  rotulo = "WhatsApp",
  size = "default",
  className,
  somenteIcone,
}: {
  oportunidadeId: string
  telefone: string
  mensagem?: string
  modelos?: ModeloResumo[]
  contexto?: ContextoMensagem
  etapa?: Etapa
  rotulo?: string
  size?: "default" | "sm" | "lg" | "icon"
  className?: string
  somenteIcone?: boolean
}) {
  const [pendente, iniciar] = useTransition()
  const doCanal = modelos.filter((m) => m.canal === "whatsapp")
  const padrao = modeloDaEtapa(doCanal, etapa)

  const abrir = (modelo?: ModeloResumo) => {
    const texto = modelo ? preencherModelo(modelo.corpo, contexto) : (mensagem ?? "")
    // Abre antes do await: navegadores bloqueiam pop-up fora do clique.
    window.open(`https://wa.me/${telefone.replace(/\D/g, "")}${texto ? `?text=${encodeURIComponent(texto)}` : ""}`, "_blank", "noopener")
    iniciar(async () => {
      const r = await registrarInteracao({
        oportunidadeId,
        tipo: "whatsapp",
        descricao: modelo ? `Conversa aberta no WhatsApp com o modelo “${modelo.nome}”.` : "Conversa aberta no WhatsApp.",
      })
      if (r.ok) toast("Conversa registrada no histórico")
      else toast.error(r.erro)
    })
  }

  const principal = (
    <Button
      type="button"
      variant="whatsapp"
      size={somenteIcone ? "icon" : size}
      onClick={() => abrir(padrao)}
      disabled={pendente}
      className={cn(doCanal.length > 1 && !somenteIcone && "border-r-0", className)}
      aria-label={somenteIcone ? `${rotulo} (abre o WhatsApp${padrao ? ` com o modelo ${padrao.nome}` : ""})` : undefined}
      title={padrao ? `Modelo: ${padrao.nome}` : undefined}
    >
      <IconeWhatsApp />
      {!somenteIcone && rotulo}
    </Button>
  )
  if (somenteIcone || doCanal.length < 2) return principal

  return (
    <div className={cn("flex", className)}>
      {principal}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="whatsapp" size={size === "lg" ? "icon-lg" : "icon"} className="w-9 px-0 md:w-8" aria-label="Escolher modelo de mensagem">
            <ChevronDown aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <ListaModelos modelos={doCanal} etapa={etapa} contexto={contexto} onEscolher={abrir} titulo="Mensagem de WhatsApp" />
      </DropdownMenu>
    </div>
  )
}

function ListaModelos({
  modelos,
  etapa,
  contexto,
  onEscolher,
  titulo,
}: {
  modelos: ModeloResumo[]
  etapa?: Etapa
  contexto: ContextoMensagem
  onEscolher: (m: ModeloResumo) => void
  titulo: string
}) {
  const ordenados = [...modelos].sort((a, b) => Number(b.etapa === etapa) - Number(a.etapa === etapa))
  return (
    <DropdownMenuContent align="end" className="w-80">
      <DropdownMenuLabel className="t-secao text-ink-3">{titulo}</DropdownMenuLabel>
      {ordenados.map((m) => {
        const vazias = variaveisVazias(`${m.assunto ?? ""} ${m.corpo}`, contexto)
        return (
          <DropdownMenuItem key={m.id} onSelect={() => onEscolher(m)} className="flex-col items-start gap-1 py-2.5">
            <span className="flex w-full items-center justify-between gap-2">
              <span className="font-semibold text-ink-1">{m.nome}</span>
              {m.etapa && <span className="t-secao text-[0.625rem] text-ink-3">{m.etapa === etapa ? "Sugerido" : nomeEtapa(m.etapa)}</span>}
            </span>
            <span className="line-clamp-2 t-legenda text-ink-3">{preencherModelo(m.corpo, contexto)}</span>
            {vazias.length > 0 && (
              <span className="flex items-center gap-1 t-legenda text-atencao">
                <AlertTriangle className="size-3" aria-hidden /> Sem {vazias.map((v) => `{${v}}`).join(", ")} para este lead
              </span>
            )}
          </DropdownMenuItem>
        )
      })}
    </DropdownMenuContent>
  )
}

/** E-mail com modelo: abre o programa de e-mail com assunto e texto prontos e registra no histórico. */
export function BotaoEmail({
  oportunidadeId,
  email,
  modelos,
  contexto,
  etapa,
  className,
}: {
  oportunidadeId: string
  email: string
  modelos: ModeloResumo[]
  contexto: ContextoMensagem
  etapa?: Etapa
  className?: string
}) {
  const [, iniciar] = useTransition()
  const doCanal = modelos.filter((m) => m.canal === "email")
  const abrir = (m?: ModeloResumo) => {
    const params = m
      ? `?subject=${encodeURIComponent(preencherModelo(m.assunto ?? "", contexto))}&body=${encodeURIComponent(preencherModelo(m.corpo, contexto))}`
      : ""
    window.location.href = `mailto:${email}${params}`
    iniciar(async () => {
      const r = await registrarInteracao({ oportunidadeId, tipo: "email", descricao: m ? `E-mail aberto com o modelo “${m.nome}”.` : "E-mail aberto." })
      if (r.ok) toast("E-mail registrado no histórico")
    })
  }
  if (!doCanal.length)
    return (
      <Button type="button" variant="secondary" className={className} onClick={() => abrir()}>
        <Mail aria-hidden />
        E-mail
      </Button>
    )
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="secondary" className={className}>
          <Mail aria-hidden />
          E-mail
          <ChevronDown aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <ListaModelos modelos={doCanal} etapa={etapa} contexto={contexto} onEscolher={abrir} titulo="E-mail" />
    </DropdownMenu>
  )
}

export function BotaoLigar({
  oportunidadeId,
  telefone,
  size = "default",
  className,
  somenteIcone,
}: {
  oportunidadeId: string
  telefone: string
  size?: "default" | "sm" | "lg" | "icon"
  className?: string
  somenteIcone?: boolean
}) {
  const [, iniciar] = useTransition()
  return (
    <Button asChild variant="secondary" size={somenteIcone ? "icon" : size} className={className}>
      <a
        href={`tel:${telefone}`}
        aria-label={somenteIcone ? "Ligar" : undefined}
        onClick={() =>
          iniciar(async () => {
            const r = await registrarInteracao({ oportunidadeId, tipo: "ligacao", descricao: "Ligação iniciada pelo CRM." })
            if (r.ok) toast("Ligação registrada no histórico", { description: "Depois, anote o resultado na linha do tempo." })
          })
        }
      >
        <Phone aria-hidden />
        {!somenteIcone && "Ligar"}
      </a>
    </Button>
  )
}

export function BotaoAssumir({ oportunidadeId, className }: { oportunidadeId: string; className?: string }) {
  const [pendente, iniciar] = useTransition()
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      className={className}
      disabled={pendente}
      onClick={() =>
        iniciar(async () => {
          const r = await assumirLead(oportunidadeId)
          if (r.ok) toast.success("Lead assumido. Ele é seu agora.")
          else toast.error(r.erro)
        })
      }
    >
      Assumir
    </Button>
  )
}
