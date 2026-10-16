import { Plus } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { Cabecalho } from "@/components/rd/cabecalho"
import { QuadroFunil } from "@/components/rd/quadro-funil"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { exigirUsuario, pode } from "@/lib/auth"
import { getFunil, getMotivosPerda } from "@/server/queries"

export const metadata: Metadata = { title: "Funil" }

export default function FunilPage() {
  return (
    <main className="flex min-h-[calc(100dvh-4rem)] flex-col pt-5 md:h-dvh md:min-h-0 md:pt-10">
      <Suspense fallback={<FunilSkeleton />}>
        <Funil />
      </Suspense>
    </main>
  )
}

async function Funil() {
  const u = await exigirUsuario()
  const [cards, motivos] = await Promise.all([getFunil(u), getMotivosPerda()])
  return (
    <>
      <div className="px-4 md:px-10">
        <Cabecalho
          sobretitulo={u.papel === "corretor" ? "Seus clientes" : "Pipeline comercial"}
          titulo="Funil"
          acoes={
            pode.criarLeads(u) && (
              <Button asChild variant="primary" className="hidden md:inline-flex">
                <Link href="/leads/novo">
                  <Plus aria-hidden />
                  Novo lead
                </Link>
              </Button>
            )
          }
        />
      </div>
      <div className="mt-6 flex min-h-0 flex-1 flex-col">
        <QuadroFunil cards={cards} motivos={motivos} usuarioId={u.id} />
      </div>
    </>
  )
}

function FunilSkeleton() {
  return (
    <div className="px-4 md:px-10" aria-busy="true" aria-label="Carregando funil">
      <Skeleton className="h-3 w-36" />
      <Skeleton className="mt-3 h-10 w-40" />
      <div className="mt-8 flex gap-4 overflow-hidden">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="flex w-[288px] shrink-0 flex-col gap-2 rounded-lg bg-surface-1 p-2">
            <Skeleton className="h-4 w-24" />
            {Array.from({ length: 3 - (i % 2) }, (_, j) => (
              <Skeleton key={j} className="h-[88px] w-full bg-surface-2" />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
