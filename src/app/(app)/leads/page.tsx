import { FileUp, Plus } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { Cabecalho, Pagina } from "@/components/rd/cabecalho"
import { ListaLeads } from "@/components/rd/lista-leads"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { exigirUsuario, pode } from "@/lib/auth"
import { getListaLeads } from "@/server/queries"

export const metadata: Metadata = { title: "Leads" }

export default function LeadsPage() {
  return (
    <Pagina>
      <Suspense fallback={<LeadsSkeleton />}>
        <Leads />
      </Suspense>
    </Pagina>
  )
}

async function Leads() {
  const u = await exigirUsuario()
  const linhas = await getListaLeads(u)
  return (
    <div className="flex flex-col gap-8">
      <Cabecalho
        sobretitulo="Carteira"
        titulo="Leads"
        descricao={`${linhas.length} oportunidades · cada linha é uma pessoa interessada em um imóvel`}
        acoes={
          pode.criarLeads(u) && (
            <>
              <Button asChild variant="secondary">
                <Link href="/leads/importar">
                  <FileUp aria-hidden />
                  Importar
                </Link>
              </Button>
              <Button asChild variant="primary">
                <Link href="/leads/novo">
                  <Plus aria-hidden />
                  Novo lead
                </Link>
              </Button>
            </>
          )
        }
      />
      <ListaLeads linhas={linhas} podeExportar={pode.verDadosPrivados(u)} />
    </div>
  )
}

function LeadsSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true" aria-label="Carregando leads">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-10 w-40" />
      </div>
      <Skeleton className="h-11 w-full max-w-sm" />
      <div className="flex flex-col gap-1">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-16 w-full" />
        ))}
      </div>
    </div>
  )
}
