import { BedDouble, Car, Plus, Ruler } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { Cabecalho, Pagina } from "@/components/rd/cabecalho"
import { FotoImovel, Valor } from "@/components/rd/primitivos"
import { Vazio } from "@/components/rd/vazio"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { exigirUsuario, pode } from "@/lib/auth"
import { reaisCurto } from "@/lib/format"
import { getImoveis } from "@/server/queries"

export const metadata: Metadata = { title: "Imóveis" }

export default function ImoveisPage() {
  return (
    <Pagina>
      <Suspense fallback={<ImoveisSkeleton />}>
        <Imoveis />
      </Suspense>
    </Pagina>
  )
}

async function Imoveis() {
  const u = await exigirUsuario()
  const imoveis = await getImoveis()
  const ativos = imoveis.filter((i) => i.status !== "vendido")
  const novo = pode.editarImoveis(u) && (
    <Button asChild variant="primary">
      <Link href="/imoveis/novo">
        <Plus aria-hidden />
        Novo imóvel
      </Link>
    </Button>
  )
  return (
    <div className="flex flex-col gap-8">
      <Cabecalho
        sobretitulo="Portfólio"
        titulo="Imóveis"
        descricao={`${ativos.length} à venda · ${reaisCurto(ativos.reduce((s, i) => s + i.valor, 0))} em VGV`}
        acoes={novo}
      />
      {imoveis.length === 0 ? (
        <Vazio ilustracao="imoveis" titulo="Cadastre o primeiro imóvel" texto="Cada lead fica vinculado a um imóvel. Comece pelo que está nos anúncios." acao={novo} />
      ) : (
        <ul className="grid gap-x-6 gap-y-10 sm:grid-cols-2 xl:grid-cols-3">
          {imoveis.map((im, i) => (
            <li key={im.id} className={i === 0 ? "sm:col-span-2 xl:col-span-2" : undefined}>
              <Link href={`/imoveis/${im.id}`} className="group block">
                <div className="relative overflow-hidden rounded-lg">
                  <FotoImovel
                    src={im.capa}
                    alt={im.titulo}
                    className={`w-full transition-transform duration-700 ease-out group-hover:scale-[1.03] ${i === 0 ? "aspect-[16/10] xl:aspect-[16/8.4]" : "aspect-[4/3]"}`}
                  />
                  <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_55%,rgb(13_14_16/0.55))]" />
                  {im.status !== "ativo" && (
                    <Badge variant={im.status === "vendido" ? "ganho" : "atencao"} className="absolute top-3 left-3 bg-grafite/80 backdrop-blur">
                      {im.status === "vendido" ? "Vendido" : "Reservado"}
                    </Badge>
                  )}
                  <span className="absolute right-3 bottom-3 t-secao text-marfim/80">{im.totalFotos} fotos</span>
                </div>
                <div className="mt-4 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="t-secao text-ink-3">{im.codigo}</p>
                    <h2 className={`mt-2 font-semibold uppercase leading-snug tracking-[0.16em] text-ink-1 group-hover:underline group-hover:decoration-champanhe group-hover:underline-offset-4 ${i === 0 ? "text-xl" : "text-base"}`}>
                      {im.titulo}
                    </h2>
                    <p className="mt-1 truncate t-legenda text-ink-3">
                      {im.condominio} · {im.bairro}
                    </p>
                  </div>
                  <Valor v={im.valor} curto className="shrink-0 pt-5 text-lg text-ink-1" />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-3 t-legenda text-ink-2">
                  {im.areaConstruida && (
                    <span className="inline-flex items-center gap-1.5">
                      <Ruler className="size-3.5 text-ink-3" aria-hidden />
                      <span className="t-valor">{im.areaConstruida.toLocaleString("pt-BR")}</span> m²
                    </span>
                  )}
                  {im.suites != null && (
                    <span className="inline-flex items-center gap-1.5">
                      <BedDouble className="size-3.5 text-ink-3" aria-hidden />
                      <span className="t-valor">{im.suites}</span> suítes
                    </span>
                  )}
                  {im.vagas != null && (
                    <span className="inline-flex items-center gap-1.5">
                      <Car className="size-3.5 text-ink-3" aria-hidden />
                      <span className="t-valor">{im.vagas}</span> vagas
                    </span>
                  )}
                  <span className="ml-auto text-ink-3">
                    <span className="t-valor text-ink-1">{im.ativos}</span> no funil · <span className="t-valor text-ink-1">{im.visitas}</span> visitas
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function ImoveisSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true" aria-label="Carregando imóveis">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-10 w-44" />
      </div>
      <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
        <Skeleton className="aspect-[16/10] sm:col-span-2" />
        <Skeleton className="aspect-[4/3]" />
        <Skeleton className="aspect-[4/3]" />
      </div>
    </div>
  )
}
