import { cn } from "cn"
import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { Suspense } from "react"
import { Cabecalho, Pagina } from "@/components/rd/cabecalho"
import { Investimentos } from "@/components/rd/investimentos"
import { Secao } from "@/components/rd/primitivos"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { hojeIso } from "@/lib/agenda"
import { exigirUsuario, pode } from "@/lib/auth"
import { intervaloPeriodo, PERIODOS, periodoValido, type Periodo } from "@/lib/dashboard"
import { nomeEtapa, ORIGENS, STATUS_PROPOSTA, textoComparacao } from "@/lib/domain"
import { SLA_MINUTOS } from "@/lib/expediente"
import { duracao, reais, reaisCurto } from "@/lib/format"
import { getDashboard, getInvestimentos } from "@/server/queries"

export const metadata: Metadata = { title: "Painel" }

type Busca = Record<string, string | string[] | undefined>

export default function PainelPage(props: { searchParams: Promise<Busca> }) {
  return (
    <Pagina>
      <Suspense fallback={<PainelSkeleton />}>
        {props.searchParams.then((sp) => (
          <Painel periodo={typeof sp.periodo === "string" && periodoValido(sp.periodo) ? sp.periodo : "mes"} />
        ))}
      </Suspense>
    </Pagina>
  )
}

/** Minutos de expediente legíveis: "3 min", "1h 20min". */
function minutos(m: number) {
  if (m < 60) return `${Math.max(1, Math.round(m))} min`
  const h = Math.floor(m / 60)
  const r = Math.round(m % 60)
  return r ? `${h}h ${r}min` : `${h}h`
}

const pct = (n: number, de: number) => (de ? `${Math.round((n / de) * 100)}%` : "—")

function Kpi({ rotulo, valor, detalhe }: { rotulo: string; valor: string; detalhe?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 border-l border-line pl-4">
      <span className="t-secao text-ink-3">{rotulo}</span>
      <span className="t-kpi truncate text-4xl md:text-5xl">{valor}</span>
      {detalhe && <span className="t-legenda text-ink-3">{detalhe}</span>}
    </div>
  )
}

/** Barras horizontais de uma série só: o número fica sempre escrito ao lado (dispensa legenda e tooltip). */
function Barras({ itens, destaque, vazio }: { itens: { nome: string; n: number; extra?: string }[]; destaque?: boolean; vazio: string }) {
  if (!itens.length || itens.every((i) => i.n === 0)) return <p className="t-legenda text-ink-3">{vazio}</p>
  const max = Math.max(...itens.map((i) => i.n))
  return (
    <ul className="flex flex-col gap-3">
      {itens.map((i) => (
        <li key={i.nome} className="grid grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_auto] items-center gap-3 t-legenda md:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_auto]">
          <span className="truncate text-ink-2" title={i.nome}>
            {i.nome}
          </span>
          <span className="h-2 bg-surface-1">
            <span className={cn("block h-full", destaque ? "bg-champanhe" : "bg-ink-3")} style={{ width: `${(i.n / max) * 100}%` }} />
          </span>
          <span className="text-right">
            <span className="t-valor text-ink-1">{i.n}</span>
            {i.extra && <span className="text-ink-3"> {i.extra}</span>}
          </span>
        </li>
      ))}
    </ul>
  )
}

async function Painel({ periodo }: { periodo: Periodo }) {
  const u = await exigirUsuario()
  if (!pode.verTodosLeads(u)) redirect("/")
  const socio = pode.verDadosPrivados(u)
  const [d, inv] = await Promise.all([getDashboard(u, periodo), socio ? getInvestimentos(intervaloPeriodo(periodo).meses) : null])
  const variacao = d.leads.anterior ? Math.round(((d.leads.total - d.leads.anterior) / d.leads.anterior) * 100) : null
  const somaAbertas = d.propostasAbertas.reduce((a, p) => a + (p.valorContraproposta ?? p.valor), 0)
  const agora = new Date()

  return (
    <div className="flex flex-col gap-12">
      <Cabecalho sobretitulo="Gestão" titulo="Painel" descricao="Do primeiro contato ao fechamento: onde o funil perde leads e quanto custa cada um." />

      <nav aria-label="Período" className="-mt-4 flex flex-wrap gap-1.5">
        {(Object.entries(PERIODOS) as [Periodo, string][]).map(([k, v]) => (
          <Link
            key={k}
            href={k === "mes" ? "/painel" : `/painel?periodo=${k}`}
            aria-current={k === periodo ? "page" : undefined}
            className="flex h-10 items-center border border-line px-3 text-[0.8125rem] text-ink-2 transition-colors hover:border-line-strong aria-[current=page]:border-champanhe aria-[current=page]:bg-champanhe-soft aria-[current=page]:text-ink-1 md:h-9"
          >
            {v}
          </Link>
        ))}
      </nav>

      <section aria-label="Indicadores" className="grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-3">
        <Kpi
          rotulo="Leads"
          valor={String(d.leads.total)}
          detalhe={variacao == null ? "Sem base no período anterior" : `${variacao > 0 ? "+" : ""}${variacao}% vs. período anterior`}
        />
        <Kpi
          rotulo="1º contato (mediana)"
          valor={d.resposta.mediana == null ? "—" : minutos(d.resposta.mediana)}
          detalhe={d.resposta.medidos ? `${pct(d.resposta.dentroSla, d.resposta.medidos)} em até ${SLA_MINUTOS} min de expediente` : "Nenhum contato medido"}
        />
        <Kpi
          rotulo="Visitas da semana"
          valor={String(d.visitasSemana.total)}
          detalhe={`${d.visitasSemana.realizadas} realizadas · ${d.visitasSemana.aRealizar} a realizar${d.visitasSemana.naoCompareceu ? ` · ${d.visitasSemana.naoCompareceu} faltas` : ""}`}
        />
        <Kpi rotulo="Propostas abertas" valor={String(d.propostasAbertas.length)} detalhe={d.propostasAbertas.length ? `${reaisCurto(somaAbertas)} em negociação` : "Nenhuma em jogo"} />
        <Kpi rotulo="Ganhos" valor={String(d.ganhos.n)} detalhe={d.ganhos.n ? `${reaisCurto(d.ganhos.valor)} em vendas` : "Nenhum fechamento no período"} />
        {d.custo && (
          <Kpi
            rotulo="Custo por lead"
            valor={d.custo.cpl == null ? "—" : reaisCurto(d.custo.cpl)}
            detalhe={d.custo.total ? `${reaisCurto(d.custo.total)} investidos · ${d.custo.leadsPagos} leads de mídia` : "Lance o investimento abaixo"}
          />
        )}
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-2">
        <Secao titulo="Conversão entre etapas">
          {d.leads.total === 0 ? (
            <p className="t-legenda text-ink-3">Nenhum lead entrou no período.</p>
          ) : (
            <ol className="flex flex-col gap-3">
              {d.funil.map((f, i) => {
                const anterior = i > 0 ? d.funil[i - 1]!.chegaram : null
                return (
                  <li key={f.etapa} className="grid grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_auto] items-center gap-3 t-legenda md:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_auto]">
                    <span className="truncate text-ink-2">{nomeEtapa(f.etapa)}</span>
                    <span className="h-2 bg-surface-1">
                      <span className="block h-full bg-champanhe" style={{ width: `${(f.chegaram / d.funil[0]!.chegaram) * 100}%` }} />
                    </span>
                    <span className="text-right">
                      <span className="t-valor text-ink-1">{f.chegaram}</span>
                      {anterior != null && <span className="text-ink-3"> · {pct(f.chegaram, anterior)}</span>}
                    </span>
                  </li>
                )
              })}
            </ol>
          )}
          <p className="t-legenda text-ink-3">Leads que entraram no período e até onde chegaram. O percentual é a passagem da etapa anterior para esta.</p>
        </Secao>

        <Secao titulo="Leads por origem">
          <Barras itens={d.porOrigem} vazio="Nenhum lead no período." />
          <h3 className="mt-6 t-secao text-ink-3">Por imóvel</h3>
          <Barras itens={d.porImovel} vazio="Nenhum lead no período." />
        </Secao>

        <Secao titulo="Motivos de perda" contagem={d.perdas.reduce((a, p) => a + p.n, 0)}>
          <Barras itens={d.perdas} vazio="Nenhuma perda registrada no período." />
        </Secao>

        <Secao titulo="Propostas em aberto" contagem={d.propostasAbertas.length}>
          {d.propostasAbertas.length === 0 ? (
            <p className="t-legenda text-ink-3">Nenhuma proposta em jogo.</p>
          ) : (
            <ul className="flex flex-col">
              {d.propostasAbertas.slice(0, 6).map((p) => {
                const atual = p.valorContraproposta ?? p.valor
                return (
                  <li key={p.id} className="border-b border-line last:border-b-0">
                    <Link href={`/oportunidades/${p.oportunidadeId}`} className="flex items-center gap-3 py-2.5 transition-colors hover:bg-surface-1">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-ink-1">{p.lead}</span>
                        <span className="block truncate t-legenda text-ink-3">
                          {p.imovel} · há {duracao(p.criadoEm, agora)}
                        </span>
                      </span>
                      <span className="text-right">
                        <span className="block t-valor text-sm text-ink-1">{reais(atual)}</span>
                        <span className="block t-legenda text-ink-3">{textoComparacao(atual, p.valorAnunciado)}</span>
                      </span>
                      <Badge variant={p.status === "contraproposta" ? "marca" : "atencao"} className="hidden sm:inline-flex">
                        {STATUS_PROPOSTA[p.status]}
                      </Badge>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
          {d.propostasAbertas.length > 6 && (
            <Link href="/propostas" className="t-secao text-champanhe-ink hover:underline">
              Ver todas
            </Link>
          )}
        </Secao>
      </div>

      {d.custo && inv && (
        <Secao titulo="Custo por lead · investimento em mídia">
          <p className="max-w-[70ch] t-corpo text-ink-3">
            Lance quanto foi investido em cada campanha no mês. O CRM divide pelos leads que chegaram com o mesmo nome de campanha e mostra quantos visitaram e
            fecharam. Campanha em branco divide pelo total de leads da origem.
          </p>
          {d.custo.linhas.length > 0 && (
            <ul className="border border-line text-sm">
              <li aria-hidden className="hidden grid-cols-[minmax(0,1.6fr)_repeat(5,minmax(0,1fr))] gap-3 border-b border-line px-3 py-2 t-secao text-champanhe-ink md:grid">
                <span>Campanha</span>
                <span className="text-right">Investido</span>
                <span className="text-right">Leads</span>
                <span className="text-right">Custo/lead</span>
                <span className="text-right">Visitaram</span>
                <span className="text-right">Ganhos</span>
              </li>
              {d.custo.linhas.map((l) => (
                <li
                  key={`${l.origem}|${l.campanha}`}
                  className="grid grid-cols-3 gap-x-3 gap-y-1 border-b border-line px-3 py-2.5 last:border-b-0 md:grid-cols-[minmax(0,1.6fr)_repeat(5,minmax(0,1fr))] md:items-baseline"
                >
                  <span className="col-span-3 min-w-0 truncate text-ink-1 md:col-span-1">
                    {l.campanha || "Geral"}
                    <span className="t-legenda text-ink-3"> · {ORIGENS[l.origem]}</span>
                  </span>
                  <Celula rotulo="Investido" valor={reais(l.valor)} />
                  <Celula rotulo="Leads" valor={String(l.leads)} />
                  <Celula rotulo="Custo/lead" valor={l.cpl == null ? "—" : reais(l.cpl)} />
                  <Celula rotulo="Visitaram" valor={String(l.visitaram)} />
                  <Celula rotulo="Ganhos" valor={String(l.ganhos)} />
                </li>
              ))}
            </ul>
          )}
          <Investimentos lancados={inv.lancados} campanhas={inv.campanhas} mesAtual={hojeIso().slice(0, 7)} />
        </Secao>
      )}
    </div>
  )
}

function Celula({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <span className="md:text-right">
      <span className="block t-legenda text-ink-3 md:hidden">{rotulo}</span>
      <span className="t-valor text-ink-1">{valor}</span>
    </span>
  )
}

function PainelSkeleton() {
  return (
    <div className="flex flex-col gap-12" aria-busy="true" aria-label="Carregando o painel">
      <Skeleton className="h-10 w-40" />
      <div className="grid grid-cols-2 gap-6 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <Skeleton className="h-72 w-full" />
    </div>
  )
}
