import { TZDate } from "@date-fns/tz"
import { CalendarClock, ClipboardCheck, MoonStar } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { BotaoAssumir, BotaoWhatsApp } from "@/components/rd/acoes-contato"
import { Cabecalho, Pagina } from "@/components/rd/cabecalho"
import { DialogoPosVisita } from "@/components/rd/dialogo-pos-visita"
import { NovaTarefa } from "@/components/rd/nova-tarefa"
import { AtivarNotificacoes } from "@/components/rd/notificacoes"
import { FotoImovel, Secao, Valor } from "@/components/rd/primitivos"
import { CronometroSla } from "@/components/rd/sla"
import { TarefaItem } from "@/components/rd/tarefa-item"
import { Vazio } from "@/components/rd/vazio"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { exigirUsuario, pode } from "@/lib/auth"
import { ORIGENS } from "@/lib/domain"
import { dentroDoExpediente, TZ } from "@/lib/expediente"
import { dataLonga, hora, primeiroNome, quando, reais } from "@/lib/format"
import { getHoje, getModelos } from "@/server/queries"

export const metadata: Metadata = { title: "Hoje" }

export default function HojePage() {
  return (
    <Pagina>
      <Suspense fallback={<HojeSkeleton />}>
        <Hoje />
      </Suspense>
    </Pagina>
  )
}

function saudacao(d: Date) {
  const h = new TZDate(d, TZ).getHours()
  // Madrugada ainda é "boa noite" no Brasil.
  return h < 5 ? "Boa noite" : h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite"
}

async function Hoje() {
  const u = await exigirUsuario()
  const agora = new Date()
  const [d, modelos] = await Promise.all([getHoje(u), getModelos("whatsapp", true)])
  const totalDia = d.atrasadas.length + d.hoje.length + d.concluidasHoje.length
  const feitas = d.concluidasHoje.length
  const progresso = totalDia ? Math.round((feitas / totalDia) * 100) : 0

  const resumo = [
    d.atrasadas.length && `${d.atrasadas.length} atrasada${d.atrasadas.length > 1 ? "s" : ""}`,
    `${d.hoje.length} para hoje`,
    d.visitasHoje.length && `${d.visitasHoje.length} visita${d.visitasHoje.length > 1 ? "s" : ""}`,
    d.posVisita.length && `${d.posVisita.length} pós-visita${d.posVisita.length > 1 ? "s" : ""} pendente${d.posVisita.length > 1 ? "s" : ""}`,
  ]
    .filter(Boolean)
    .join(" · ")

  return (
    <div className="flex flex-col gap-10">
      <Cabecalho sobretitulo={dataLonga(agora)} editorial titulo={`${saudacao(agora)}, ${primeiroNome(u.nome)}.`} descricao={resumo} acoes={<NovaTarefa />} />

      {pode.verTodosLeads(u) && <AtivarNotificacoes compacto />}

      {/* Progresso do dia: uma linha fina em champanhe, sem gráfico decorativo */}
      {totalDia > 0 && (
        <div className="-mt-4 flex items-center gap-4" aria-label={`${feitas} de ${totalDia} tarefas do dia concluídas`}>
          <div className="h-px flex-1 overflow-hidden bg-line">
            <div className="h-full bg-champanhe transition-[width] duration-500 ease-out" style={{ width: `${progresso}%` }} />
          </div>
          <span className="t-legenda t-valor text-ink-3">
            {feitas}/{totalDia}
          </span>
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-10">
          {d.novos.length > 0 && (
            <Secao
              titulo="Aguardando primeiro contato"
              contagem={d.novos.length}
              acao={
                !dentroDoExpediente(agora) && (
                  <span className="flex items-center gap-1 t-legenda text-fria">
                    <MoonStar className="size-3.5" aria-hidden /> Fora do expediente
                  </span>
                )
              }
            >
              <ul className="flex flex-col gap-2">
                {d.novos.map((n) => (
                  <li key={n.id} className="flex items-center gap-3 border border-line bg-surface-2 p-2 pr-3">
                    <Link href={`/oportunidades/${n.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                      <FotoImovel src={n.imovel?.capa} alt={n.imovel?.titulo ?? ""} className="h-14 w-16 shrink-0" />
                      <span className="min-w-0">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-[0.9375rem] font-semibold leading-tight text-ink-1">{n.lead.nome}</span>
                          <CronometroSla entrouEm={n.entrouEm} primeiroContatoEm={null} className="shrink-0 sm:hidden" />
                        </span>
                        <span className="block truncate t-legenda text-ink-3">
                          {n.imovel ? (
                            <>
                              {n.imovel.titulo} · <Valor v={n.imovel.valor} curto />
                            </>
                          ) : (
                            <span className="text-atencao">Imóvel a definir</span>
                          )}{" "}
                          · {ORIGENS[n.origem]}
                        </span>
                      </span>
                    </Link>
                    <CronometroSla entrouEm={n.entrouEm} primeiroContatoEm={null} className="hidden sm:inline-flex" />
                    {!n.responsavelId && <BotaoAssumir oportunidadeId={n.id} className="hidden md:inline-flex" />}
                    <BotaoWhatsApp
                      oportunidadeId={n.id}
                      telefone={n.lead.telefone}
                      modelos={modelos}
                      etapa="novo"
                      contexto={{
                        primeiro_nome: primeiroNome(n.lead.nome),
                        nome: n.lead.nome,
                        imovel: n.imovel?.titulo ?? "nossos imóveis",
                        valor: n.imovel ? reais(n.imovel.valor) : null,
                        seu_nome: primeiroNome(u.nome),
                      }}
                      somenteIcone
                    />
                  </li>
                ))}
              </ul>
            </Secao>
          )}

          {d.posVisita.length > 0 && (
            <Secao titulo="Pós-visita pendente" contagem={d.posVisita.length}>
              <ul className="flex flex-col gap-2">
                {d.posVisita.map((v) => (
                  <li key={v.id} className="flex flex-col gap-3 border border-line bg-surface-2 p-2 pr-3 sm:flex-row sm:items-center">
                    <Link href={`/oportunidades/${v.oportunidadeId}`} className="flex min-w-0 flex-1 items-center gap-3">
                      <FotoImovel src={v.imovel.capa} alt="" className="h-14 w-16 shrink-0" />
                      <span className="min-w-0">
                        <span className="block truncate text-[0.9375rem] font-semibold leading-tight text-ink-1">{v.lead.nome}</span>
                        <span className="block truncate t-legenda text-ink-3">
                          {v.imovel.titulo} · <span className="text-atencao">{quando(v.agendadaPara, agora)}</span>
                          {v.conduzidaPor && ` · com ${primeiroNome(v.conduzidaPor)}`}
                        </span>
                      </span>
                    </Link>
                    <DialogoPosVisita visita={{ id: v.id, agendadaPara: v.agendadaPara, lead: v.lead.nome, imovel: v.imovel.titulo }} />
                  </li>
                ))}
              </ul>
            </Secao>
          )}

          <Secao titulo="Tarefas" contagem={d.atrasadas.length + d.hoje.length}>
            {d.atrasadas.length + d.hoje.length + d.concluidasHoje.length === 0 ? (
              <Vazio
                ilustracao="tarefas"
                titulo="Dia livre de pendências"
                texto="Nenhuma tarefa vence hoje. Bom momento para revisar os leads em nutrição."
                acao={
                  <Button asChild variant="ghost">
                    <Link href="/funil">Abrir o funil</Link>
                  </Button>
                }
              />
            ) : (
              <ul className="pl-3 md:pl-4">
                {d.atrasadas.map((t) => (
                  <TarefaItem key={t.id} t={t} estado="atrasada" />
                ))}
                {d.hoje.map((t) => (
                  <TarefaItem key={t.id} t={t} estado="hoje" />
                ))}
                {d.concluidasHoje.map((t) => (
                  <TarefaItem key={t.id} t={t} estado="concluida" />
                ))}
              </ul>
            )}
          </Secao>

          {d.proximas.length > 0 && (
            <Secao titulo="Próximos dias" contagem={d.proximas.length}>
              <ul className="pl-3 opacity-80 md:pl-4">
                {d.proximas.map((t) => (
                  <TarefaItem key={t.id} t={t} estado="proxima" />
                ))}
              </ul>
            </Secao>
          )}
        </div>

        <aside className="flex flex-col gap-10">
          <Secao
            titulo="Visitas de hoje"
            contagem={d.visitasHoje.length}
            acao={
              <Link href="/agenda" className="t-secao text-ink-3 underline decoration-pedra underline-offset-[6px] hover:text-ink-1">
                Agenda
              </Link>
            }
          >
            {d.visitasHoje.length === 0 ? (
              <Vazio compacto ilustracao="imoveis" titulo="Nenhuma visita hoje" texto="Visitas agendadas aparecem aqui no dia." />
            ) : (
              <ul className="flex flex-col gap-3">
                {d.visitasHoje.map((v) => (
                  <li key={v.id}>
                    <Link href={`/oportunidades/${v.oportunidadeId}`} className="group block border border-line bg-surface-2 transition-colors hover:border-line-strong">
                      <FotoImovel src={v.imovel.capa} alt={v.imovel.titulo} className="aspect-[16/7] w-full" />
                      <div className="flex items-center gap-3 p-3">
                        <span className="flex flex-col items-center border-r border-line pr-3 text-visita">
                          <CalendarClock className="size-4" aria-hidden />
                          <span className="t-valor text-lg leading-tight">{hora(v.agendadaPara)}</span>
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-ink-1">{v.lead.nome}</span>
                          <span className="block truncate t-legenda text-ink-3">
                            {v.imovel.titulo} · com {v.conduzidaPor ? primeiroNome(v.conduzidaPor) : "—"}
                          </span>
                        </span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Secao>
          {d.posVisita.length === 0 && d.visitasHoje.length > 0 && (
            <p className="flex items-start gap-2 t-legenda text-ink-3">
              <ClipboardCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
              Depois de cada visita, registre como foi: temperatura, objeções e próximo passo. O CRM cria os follow-ups D+1, D+3 e D+7.
            </p>
          )}
        </aside>
      </div>
    </div>
  )
}

function HojeSkeleton() {
  return (
    <div className="flex flex-col gap-10" aria-busy="true" aria-label="Carregando">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-3 w-40" />
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-4 w-56" />
      </div>
      <div className="flex flex-col gap-2">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-14 w-full" />
        ))}
      </div>
    </div>
  )
}
