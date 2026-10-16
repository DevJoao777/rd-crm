import { CalendarPlus } from "lucide-react"
import type { Metadata } from "next"
import { Suspense } from "react"
import { AgendaVisitas } from "@/components/rd/agenda"
import { Cabecalho, Pagina } from "@/components/rd/cabecalho"
import { AgendarVisita } from "@/components/rd/detalhe-acoes"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { dataValida, hojeIso, intervalo, rotuloPeriodo, type Visao } from "@/lib/agenda"
import { exigirUsuario } from "@/lib/auth"
import { getAgenda, getEquipe, getModelos, getOportunidadesParaAgendar } from "@/server/queries"

export const metadata: Metadata = { title: "Agenda" }

type Busca = Record<string, string | string[] | undefined>

export default function AgendaPage(props: { searchParams: Promise<Busca> }) {
  return (
    <Pagina larga className="max-w-[90rem]">
      <Suspense fallback={<AgendaSkeleton />}>
        {props.searchParams.then((sp) => (
          <Agenda sp={sp} />
        ))}
      </Suspense>
    </Pagina>
  )
}

const texto = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined)

async function Agenda({ sp }: { sp: Busca }) {
  const u = await exigirUsuario()
  const visaoPedida = texto(sp.visao)
  const visao: Visao = visaoPedida === "dia" || visaoPedida === "mes" ? visaoPedida : "semana"
  const dataPedida = texto(sp.data)
  const hoje = hojeIso()
  const data = dataValida(dataPedida) ? dataPedida : hoje
  // Corretor começa vendo as próprias visitas; pré-venda e sócios, todas.
  const quemPedido = texto(sp.quem)
  const quem = quemPedido === "meus" || quemPedido === "todos" ? quemPedido : u.papel === "corretor" ? "meus" : "todos"
  const { inicio, fim, dias } = intervalo(visao, data)
  const [visitas, equipe, oportunidades, modelos] = await Promise.all([
    getAgenda(u, inicio, fim, quem),
    getEquipe(),
    getOportunidadesParaAgendar(u),
    getModelos("whatsapp", true),
  ])

  return (
    <div className="flex flex-col gap-8">
      <Cabecalho
        sobretitulo={rotuloPeriodo(visao, data)}
        titulo="Agenda"
        acoes={
          <AgendarVisita
            oportunidades={oportunidades}
            equipe={equipe}
            corretorAtual={u.papel === "corretor" ? u.id : null}
            gatilho={
              <Button variant="primary">
                <CalendarPlus aria-hidden />
                Agendar visita
              </Button>
            }
          />
        }
      />
      <AgendaVisitas visao={visao} data={data} hoje={hoje} quem={quem} dias={dias} visitas={visitas} modelos={modelos} usuarioNome={u.nome} />
    </div>
  )
}

function AgendaSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true" aria-label="Carregando agenda">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-3 w-40" />
        <Skeleton className="h-10 w-48" />
      </div>
      <Skeleton className="h-11 w-full max-w-xl" />
      <Skeleton className="h-[600px] w-full" />
    </div>
  )
}
