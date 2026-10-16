import { Download } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { Cabecalho, Pagina } from "@/components/rd/cabecalho"
import { FotoImovel } from "@/components/rd/primitivos"
import { Vazio } from "@/components/rd/vazio"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import type { PropostaStatus } from "@/db/schema"
import { hojeIso } from "@/lib/agenda"
import { exigirUsuario, pode } from "@/lib/auth"
import { PROPOSTA_EM_ABERTO, STATUS_PROPOSTA, textoComparacao } from "@/lib/domain"
import { dataCurta, reais, reaisCurto } from "@/lib/format"
import { getPropostas } from "@/server/queries"

export const metadata: Metadata = { title: "Propostas" }

type Busca = Record<string, string | string[] | undefined>

const VARIANTE: Record<PropostaStatus, "atencao" | "marca" | "ganho" | "sla" | "perdido"> = {
  aberta: "atencao",
  contraproposta: "marca",
  aceita: "ganho",
  recusada: "sla",
  cancelada: "perdido",
  substituida: "perdido",
}

export default function PropostasPage(props: { searchParams: Promise<Busca> }) {
  return (
    <Pagina>
      <Suspense fallback={<PropostasSkeleton />}>
        {props.searchParams.then((sp) => (
          <Propostas todas={sp.filtro === "todas"} />
        ))}
      </Suspense>
    </Pagina>
  )
}

async function Propostas({ todas }: { todas: boolean }) {
  const u = await exigirUsuario()
  const linhas = await getPropostas(u, todas ? "todas" : "abertas")
  const hoje = hojeIso()
  const emJogo = linhas.filter((p) => PROPOSTA_EM_ABERTO.includes(p.status))
  const soma = emJogo.reduce((a, p) => a + (p.valorContraproposta ?? p.valor), 0)

  return (
    <div className="flex flex-col gap-8">
      <Cabecalho
        sobretitulo="Negociação"
        titulo="Propostas"
        descricao={
          emJogo.length
            ? `${emJogo.length} em aberto · ${reaisCurto(soma)} em negociação`
            : "Nenhuma proposta em aberto. Elas são registradas na ficha de cada lead."
        }
        acoes={
          pode.verDadosPrivados(u) && (
            <Button asChild variant="secondary">
              <a href={`/api/exportar/propostas?formato=xlsx${todas ? "&filtro=todas" : ""}`}>
                <Download aria-hidden /> Exportar
              </a>
            </Button>
          )
        }
      />

      <nav aria-label="Filtro" className="flex gap-1.5">
        {(
          [
            ["abertas", "Em aberto"],
            ["todas", "Todas"],
          ] as const
        ).map(([k, v]) => (
          <Link
            key={k}
            href={k === "todas" ? "/propostas?filtro=todas" : "/propostas"}
            aria-current={(k === "todas") === todas ? "page" : undefined}
            className="flex h-10 items-center border border-line px-3 text-[0.8125rem] text-ink-2 transition-colors hover:border-line-strong aria-[current=page]:border-champanhe aria-[current=page]:bg-champanhe-soft aria-[current=page]:text-ink-1 md:h-9"
          >
            {v}
          </Link>
        ))}
      </nav>

      {linhas.length === 0 ? (
        <Vazio
          ilustracao="busca"
          titulo={todas ? "Nenhuma proposta registrada" : "Nenhuma proposta em aberto"}
          texto="Na ficha do lead, use “Registrar proposta” quando o cliente fizer uma oferta."
          acao={
            <Button asChild variant="secondary" size="sm">
              <Link href="/funil">Abrir o funil</Link>
            </Button>
          }
        />
      ) : (
        <ul className="border border-line bg-surface-2">
          {linhas.map((p) => {
            const vencida = PROPOSTA_EM_ABERTO.includes(p.status) && p.validaAte != null && p.validaAte < hoje
            const atual = p.valorFechado ?? p.valorContraproposta ?? p.valor
            return (
              <li key={p.id} className="border-b border-line last:border-b-0">
                <Link
                  href={`/oportunidades/${p.oportunidadeId}`}
                  className="grid grid-cols-[48px_minmax(0,1fr)] items-center gap-x-3 gap-y-1 px-3 py-3 transition-colors hover:bg-surface-1 md:grid-cols-[56px_minmax(0,1.4fr)_minmax(0,1fr)_150px_140px] md:gap-4 md:px-4"
                >
                  <FotoImovel src={p.imovel.capa} alt="" className="row-span-2 size-12 md:row-span-1 md:h-10 md:w-14" />
                  <span className="min-w-0">
                    <span className="block truncate text-[0.9375rem] font-semibold text-ink-1">{p.lead}</span>
                    <span className="block truncate t-legenda text-ink-3">
                      {p.imovel.titulo} · {dataCurta(p.criadoEm)}
                      {p.criadoPor && ` · ${p.criadoPor.split(" ")[0]}`}
                    </span>
                  </span>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 t-legenda text-ink-3">
                    <span>
                      <span className="t-valor text-ink-1">{reais(atual)}</span> · {textoComparacao(atual, p.valorAnunciado)}
                    </span>
                    <Badge variant={vencida ? "sla" : VARIANTE[p.status]} className="md:hidden">
                      {vencida ? "Vencida" : STATUS_PROPOSTA[p.status]}
                    </Badge>
                  </span>
                  <span className="hidden md:block">
                    <Badge variant={vencida ? "sla" : VARIANTE[p.status]}>{vencida ? "Validade vencida" : STATUS_PROPOSTA[p.status]}</Badge>
                  </span>
                  <span className="hidden text-right t-legenda text-ink-3 md:block">
                    {p.valorFechado != null ? "Fechado" : p.valorContraproposta != null ? "Contraproposta" : "Oferta do cliente"}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function PropostasSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true" aria-label="Carregando propostas">
      <Skeleton className="h-10 w-48" />
      <div className="flex flex-col gap-1">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-16 w-full" />
        ))}
      </div>
    </div>
  )
}
