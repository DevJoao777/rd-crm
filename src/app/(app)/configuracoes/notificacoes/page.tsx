import { BellRing, MoonStar, TimerReset } from "lucide-react"
import type { Metadata } from "next"
import { Suspense } from "react"
import { AtivarNotificacoes } from "@/components/rd/notificacoes"
import { Secao } from "@/components/rd/primitivos"
import { Skeleton } from "@/components/ui/skeleton"
import { exigirUsuario, pode } from "@/lib/auth"
import { dataHora } from "@/lib/format"
import { getMinhasInscricoesPush } from "@/server/queries"

export const metadata: Metadata = { title: "Notificações" }

export default function NotificacoesPage() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex flex-col gap-10">
        <Secao titulo="Este aparelho">
          <AtivarNotificacoes />
        </Secao>
        <Suspense fallback={<Skeleton className="h-24 w-full" />}>
          <Aparelhos />
        </Suspense>
      </div>
      <aside className="flex flex-col gap-6">
        <Secao titulo="Quando você é avisado">
          <ul className="flex flex-col gap-4 text-sm text-ink-2">
            <li className="flex gap-3">
              <BellRing className="mt-0.5 size-4 shrink-0 text-champanhe" aria-hidden />
              <span>
                <strong className="font-semibold text-ink-1">Lead novo</strong> pelo Meta, landing page ou integração. Vai para a pré-venda e os sócios.
              </span>
            </li>
            <li className="flex gap-3">
              <MoonStar className="mt-0.5 size-4 shrink-0 text-fria" aria-hidden />
              <span>
                <strong className="font-semibold text-ink-1">Fora do expediente</strong> (seg–sex, 8h–18h): o aviso diz que o lead chegou fora do horário. O SLA começa
                na abertura, mas dá para responder antes.
              </span>
            </li>
            <li className="flex gap-3">
              <TimerReset className="mt-0.5 size-4 shrink-0 text-sla" aria-hidden />
              <span>
                <strong className="font-semibold text-ink-1">SLA estourado</strong>: lead com mais de 5 minutos de expediente sem primeiro contato. Um aviso por lead.
              </span>
            </li>
          </ul>
        </Secao>
        <p className="t-legenda text-ink-3">
          No iPhone, instale o CRM na tela de início (Compartilhar → Adicionar à Tela de Início) e ative por ele. No Android e no computador, funciona direto no
          Chrome ou no Edge.
        </p>
      </aside>
    </div>
  )
}

async function Aparelhos() {
  const u = await exigirUsuario()
  const aparelhos = await getMinhasInscricoesPush(u)
  return (
    <Secao titulo="Seus aparelhos com notificação" contagem={aparelhos.length}>
      {aparelhos.length === 0 ? (
        <p className="t-legenda text-ink-3">
          Nenhum aparelho ainda.{pode.verTodosLeads(u) ? " Ative no celular que você usa no dia a dia para não perder lead fora do expediente." : ""}
        </p>
      ) : (
        <ul className="flex flex-col">
          {aparelhos.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 border-b border-line py-2.5 last:border-b-0">
              <span className="text-sm text-ink-1">{a.dispositivo ?? "Aparelho"}</span>
              <span className="t-legenda text-ink-3">desde {dataHora(a.criadoEm)}</span>
            </li>
          ))}
        </ul>
      )}
    </Secao>
  )
}
