import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Suspense } from "react"
import { EditorCadencias } from "@/components/rd/editor-cadencias"
import { Skeleton } from "@/components/ui/skeleton"
import { exigirUsuario, pode } from "@/lib/auth"
import { getRegrasCadencia } from "@/server/queries"

export const metadata: Metadata = { title: "Cadências" }

export default function CadenciasPage() {
  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-[70ch] t-corpo text-ink-3">
        Quando um card entra numa etapa, o CRM cria estas tarefas sozinho, contando em dias úteis (seg–sex). Ao mudar de etapa, as tarefas automáticas ainda
        abertas da etapa anterior saem da lista. Tarefas criadas à mão nunca são apagadas.
      </p>
      <Suspense fallback={<Skeleton className="h-[480px] w-full" />}>
        <Conteudo />
      </Suspense>
    </div>
  )
}

async function Conteudo() {
  const u = await exigirUsuario()
  if (!pode.verDadosPrivados(u)) redirect("/configuracoes/notificacoes")
  return <EditorCadencias regras={await getRegrasCadencia()} />
}
