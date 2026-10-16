import { ArrowLeft } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { Suspense } from "react"
import { Cabecalho, Pagina } from "@/components/rd/cabecalho"
import { FormImovel } from "@/components/rd/form-imovel"
import { Skeleton } from "@/components/ui/skeleton"
import { exigirUsuario, pode } from "@/lib/auth"

export const metadata: Metadata = { title: "Novo imóvel" }

export default function NovoImovelPage() {
  return (
    <Pagina className="max-w-3xl">
      <Link href="/imoveis" className="mb-4 inline-flex h-10 items-center gap-1.5 t-secao text-ink-3 hover:text-ink-1">
        <ArrowLeft className="size-4" aria-hidden />
        Imóveis
      </Link>
      <Cabecalho sobretitulo="Portfólio" titulo="Novo imóvel" descricao="Depois de salvar, você adiciona as fotos na página do imóvel." />
      <Suspense fallback={<Skeleton className="mt-8 h-[720px] w-full" />}>
        <Form />
      </Suspense>
    </Pagina>
  )
}

async function Form() {
  const u = await exigirUsuario()
  if (!pode.editarImoveis(u)) redirect("/imoveis")
  return <FormImovel podePrivado={pode.verDadosPrivados(u)} />
}
