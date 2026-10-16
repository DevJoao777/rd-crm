import { ArrowLeft, Lock, Pencil, PlayCircle, View } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { Documentos } from "@/components/rd/documentos"
import { GaleriaFotos } from "@/components/rd/galeria-fotos"
import { FotoImovel, Secao } from "@/components/rd/primitivos"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { exigirUsuario, pode } from "@/lib/auth"
import { CATEGORIAS_DOC_IMOVEL, ETAPAS_ATIVAS, nomeEtapa } from "@/lib/domain"
import { reais, telefoneLegivel } from "@/lib/format"
import { getImovel } from "@/server/queries"

export const metadata: Metadata = { title: "Imóvel" }

export default function ImovelPage(props: PageProps<"/imoveis/[id]">) {
  return (
    <Suspense fallback={<ImovelSkeleton />}>
      {props.params.then(({ id }) => (
        <Imovel id={id} />
      ))}
    </Suspense>
  )
}

async function Imovel({ id }: { id: string }) {
  const u = await exigirUsuario()
  const im = await getImovel(u, id)
  const capa = im.fotos[0]
  const contagem = new Map(im.funil.map((f) => [f.etapa, f.n]))
  const maxFunil = Math.max(1, ...ETAPAS_ATIVAS.map((e) => contagem.get(e) ?? 0))
  const specs: [string, string | null][] = [
    ["Área construída", im.areaConstruida ? `${im.areaConstruida.toLocaleString("pt-BR")} m²` : null],
    ["Terreno", im.areaTerreno ? `${im.areaTerreno.toLocaleString("pt-BR")} m²` : null],
    ["Suítes", im.suites != null ? String(im.suites) : null],
    ["Quartos", im.quartos != null ? String(im.quartos) : null],
    ["Vagas", im.vagas != null ? String(im.vagas) : null],
    ["Valor do m²", im.areaConstruida ? reais(Math.round(im.valorAnunciado / im.areaConstruida)) : null],
  ]

  return (
    <main className="pb-12">
      {/* Capa grande, de ponta a ponta */}
      <div className="relative">
        <FotoImovel src={capa?.url} alt={im.titulo} className="aspect-[4/3] w-full sm:aspect-[16/9] lg:aspect-[21/9]" />
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgb(13_14_16/0.45)_0%,transparent_25%,transparent_45%,rgb(13_14_16/0.92)_100%)]" />
        <Link href="/imoveis" className="absolute top-4 left-4 inline-flex h-10 items-center gap-1.5 bg-grafite/55 px-3 t-secao text-marfim backdrop-blur hover:bg-grafite/75 md:top-6 md:left-10">
          <ArrowLeft className="size-4" aria-hidden />
          Imóveis
        </Link>
        <div className="absolute inset-x-4 bottom-5 text-marfim md:inset-x-10 md:bottom-8">
          <div className="mb-2 flex items-center gap-2">
            <span className="t-rotulo text-champanhe-fixo">{im.codigo}</span>
            {im.status !== "ativo" && <Badge variant={im.status === "vendido" ? "ganho" : "atencao"} className="bg-grafite/70">{im.status}</Badge>}
          </div>
          <h1 className="t-titulo text-marfim">{im.titulo}</h1>
          <p className="mt-3 text-sm font-light text-nevoa">
            {im.condominio} · {im.bairro}, {im.cidade}
          </p>
        </div>
      </div>

      <div className="mx-auto mt-8 grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-10 px-4 md:px-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="t-rotulo text-champanhe-ink">Valor anunciado</p>
              <p className="t-kpi mt-2 md:text-[3.5rem]">{reais(im.valorAnunciado)}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {im.tourVirtualUrl && (
                <Button asChild variant="secondary">
                  <a href={im.tourVirtualUrl} target="_blank" rel="noopener">
                    <View aria-hidden />
                    Tour virtual
                  </a>
                </Button>
              )}
              {im.videoUrl && (
                <Button asChild variant="secondary">
                  <a href={im.videoUrl} target="_blank" rel="noopener">
                    <PlayCircle aria-hidden />
                    Vídeo
                  </a>
                </Button>
              )}
              {pode.editarImoveis(u) && (
                <Button asChild variant={im.tourVirtualUrl || im.videoUrl ? "ghost" : "secondary"}>
                  <Link href={`/imoveis/${im.id}/editar`}>
                    <Pencil aria-hidden />
                    Editar imóvel
                  </Link>
                </Button>
              )}
            </div>
          </div>

          <dl className="grid grid-cols-2 border-y border-line sm:grid-cols-3">
            {specs
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k} className="border-line py-4 pr-4 [&:not(:nth-child(3n))]:sm:border-r [&:nth-child(n+4)]:sm:border-t">
                  <dt className="t-legenda text-ink-3">{k}</dt>
                  <dd className="mt-1 t-valor text-lg text-ink-1">{v}</dd>
                </div>
              ))}
          </dl>

          {im.descricao && <p className="max-w-[70ch] t-corpo text-ink-2">{im.descricao}</p>}

          {im.caracteristicas.length > 0 && (
            <Secao titulo="Diferenciais">
              <ul className="flex flex-wrap gap-2">
                {im.caracteristicas.map((c) => (
                  <li key={c} className="rounded-xs border border-line px-3 py-1.5 text-sm text-ink-2">
                    {c}
                  </li>
                ))}
              </ul>
            </Secao>
          )}

          <Secao titulo="Plantas e documentos" contagem={im.documentos.length}>
            <Documentos
              alvo={{ tipo: "imovel", id: im.id }}
              documentos={im.documentos}
              categorias={CATEGORIAS_DOC_IMOVEL}
              podeEnviar={pode.editarImoveis(u)}
              podeExcluir={pode.excluir(u)}
              vazio={
                pode.editarImoveis(u)
                  ? "Nenhum arquivo ainda. Anexe plantas, memorial descritivo e a documentação para ter tudo à mão ao atender."
                  : "Nenhuma planta ou documento anexado."
              }
            />
          </Secao>

          <Secao titulo="Fotos" contagem={im.fotos.length}>
            <GaleriaFotos imovelId={im.id} fotos={im.fotos} podeEditar={pode.editarImoveis(u)} podeExcluir={pode.excluir(u)} />
          </Secao>
        </div>

        <aside className="flex flex-col gap-10">
          <Secao titulo="Funil deste imóvel">
            <ul className="flex flex-col gap-2.5">
              {ETAPAS_ATIVAS.map((e) => {
                const n = contagem.get(e) ?? 0
                return (
                  <li key={e} className="grid grid-cols-[120px_1fr_24px] items-center gap-3 t-legenda">
                    <span className="truncate text-ink-3">{nomeEtapa(e)}</span>
                    <span className="h-1.5 bg-surface-1">
                      <span className="block h-full bg-champanhe" style={{ width: `${(n / maxFunil) * 100}%` }} />
                    </span>
                    <span className="text-right t-valor text-ink-1">{n}</span>
                  </li>
                )
              })}
              <li className="mt-2 flex justify-between border-t border-line pt-2 t-legenda text-ink-3">
                <span>
                  Ganhos <span className="t-valor text-ganho">{contagem.get("ganho") ?? 0}</span>
                </span>
                <span>
                  Perdidos <span className="t-valor text-ink-2">{contagem.get("perdido") ?? 0}</span>
                </span>
                <span>
                  Nutrição <span className="t-valor text-ink-2">{contagem.get("nutricao") ?? 0}</span>
                </span>
              </li>
            </ul>
          </Secao>

          {pode.verDadosPrivados(u) && (
            <Secao titulo="Proprietário e comissão" acao={<Lock className="size-3.5 text-ink-3" aria-label="Visível só para sócios" />}>
              {im.privado ? (
                <dl className="flex flex-col gap-3 text-sm">
                  <div>
                    <dt className="t-legenda text-ink-3">Proprietário</dt>
                    <dd className="text-ink-1">{im.privado.proprietarioNome ?? "—"}</dd>
                    {im.privado.proprietarioTelefone && <dd className="t-valor text-ink-2">{telefoneLegivel(im.privado.proprietarioTelefone)}</dd>}
                  </div>
                  <div>
                    <dt className="t-legenda text-ink-3">Comissão</dt>
                    <dd className="t-valor text-ink-1">
                      {im.privado.comissaoPercentual != null
                        ? `${im.privado.comissaoPercentual.toLocaleString("pt-BR")}% · ${reais((im.valorAnunciado * im.privado.comissaoPercentual) / 100)}`
                        : "—"}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="t-legenda text-ink-3">Sem dados cadastrados.</p>
              )}
            </Secao>
          )}
        </aside>
      </div>
    </main>
  )
}

function ImovelSkeleton() {
  return (
    <main aria-busy="true" aria-label="Carregando imóvel">
      <Skeleton className="aspect-[4/3] w-full rounded-none sm:aspect-[16/9] lg:aspect-[21/9]" />
      <div className="mx-auto mt-8 max-w-6xl px-4 md:px-10">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="mt-6 h-24 w-full" />
      </div>
    </main>
  )
}
