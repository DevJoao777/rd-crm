import type { Metadata } from "next"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { Suspense } from "react"
import { Cabecalho, Pagina } from "@/components/rd/cabecalho"
import { FormNovoLead } from "@/components/rd/form-novo-lead"
import { Skeleton } from "@/components/ui/skeleton"
import { exigirUsuario, pode } from "@/lib/auth"
import { getImoveis } from "@/server/queries"
import { redirect } from "next/navigation"

export const metadata: Metadata = { title: "Novo lead" }

export default function NovoLeadPage() {
  return (
    <Pagina className="max-w-3xl">
      <Link href="/leads" className="mb-4 inline-flex h-10 items-center gap-1.5 t-secao text-ink-3 hover:text-ink-1">
        <ArrowLeft className="size-4" aria-hidden />
        Leads
      </Link>
      <Cabecalho
        sobretitulo="Cadastro manual"
        titulo="Novo lead"
        descricao="Para contatos de WhatsApp, indicações e parceiros. Leads do Meta e das landing pages entram sozinhos pela integração."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-[640px] w-full" />}>
        <Formulario />
      </Suspense>
    </Pagina>
  )
}

async function Formulario() {
  const u = await exigirUsuario()
  if (!pode.criarLeads(u)) redirect("/")
  const imoveis = (await getImoveis()).filter((i) => i.status !== "vendido")
  return (
    <FormNovoLead
      imoveis={imoveis.map((i) => ({ id: i.id, codigo: i.codigo, titulo: i.titulo, condominio: i.condominio, status: i.status, valor: i.valor, capa: i.capa }))}
    />
  )
}
