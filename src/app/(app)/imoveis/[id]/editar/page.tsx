import { ArrowLeft } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { Suspense } from "react"
import { Cabecalho, Pagina } from "@/components/rd/cabecalho"
import { FormImovel } from "@/components/rd/form-imovel"
import { Skeleton } from "@/components/ui/skeleton"
import { exigirUsuario, pode } from "@/lib/auth"
import { getImovel } from "@/server/queries"

export const metadata: Metadata = { title: "Editar imóvel" }

export default function EditarImovelPage(props: PageProps<"/imoveis/[id]/editar">) {
  return (
    <Pagina className="max-w-3xl">
      <Suspense fallback={<Skeleton className="h-[800px] w-full" />}>
        {props.params.then(({ id }) => (
          <Editar id={id} />
        ))}
      </Suspense>
    </Pagina>
  )
}

async function Editar({ id }: { id: string }) {
  const u = await exigirUsuario()
  if (!pode.editarImoveis(u)) redirect(`/imoveis/${id}`)
  const im = await getImovel(u, id)
  return (
    <>
      <Link href={`/imoveis/${id}`} className="mb-4 inline-flex h-10 items-center gap-1.5 t-secao text-ink-3 hover:text-ink-1">
        <ArrowLeft className="size-4" aria-hidden />
        {im.titulo}
      </Link>
      <Cabecalho sobretitulo={im.codigo} titulo="Editar imóvel" />
      <FormImovel
        podePrivado={pode.verDadosPrivados(u)}
        inicial={{
          ...im,
          proprietarioNome: im.privado?.proprietarioNome,
          proprietarioTelefone: im.privado?.proprietarioTelefone,
          comissaoPercentual: im.privado?.comissaoPercentual,
        }}
      />
    </>
  )
}
