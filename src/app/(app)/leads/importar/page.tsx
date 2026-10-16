import { ArrowLeft } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { Suspense } from "react"
import { Cabecalho, Pagina } from "@/components/rd/cabecalho"
import { Importador } from "@/components/rd/importador"
import { Skeleton } from "@/components/ui/skeleton"
import { exigirUsuario, pode } from "@/lib/auth"

export const metadata: Metadata = { title: "Importar planilha" }

export default function ImportarPage() {
  return (
    <Pagina className="max-w-5xl">
      <Link href="/leads" className="mb-4 inline-flex h-10 items-center gap-1.5 t-secao text-ink-3 hover:text-ink-1">
        <ArrowLeft className="size-4" aria-hidden />
        Leads
      </Link>
      <Cabecalho
        sobretitulo="Leads"
        titulo="Importar planilha"
        descricao="Traga os leads que vocês já têm em Excel ou CSV. Telefone repetido não vira lead duplicado, e nada é gravado antes de você ver a simulação."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-64 w-full" />}>
        <Conteudo />
      </Suspense>
    </Pagina>
  )
}

async function Conteudo() {
  const u = await exigirUsuario()
  if (!pode.criarLeads(u)) redirect("/leads")
  return <Importador podeAtribuirAMim={u.papel !== "corretor"} />
}
