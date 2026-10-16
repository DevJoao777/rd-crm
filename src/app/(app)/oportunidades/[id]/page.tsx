import { ArrowLeft, CalendarClock, CalendarPlus, HelpCircle, Mail, MoonStar, Phone, PlayCircle, View } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { BotaoEmail, BotaoLigar, BotaoWhatsApp } from "@/components/rd/acoes-contato"
import { DefinirImovel } from "@/components/rd/definir-imovel"
import {
  AdicionarInteresse,
  AgendarVisita,
  Atribuicao,
  EditarQualificacao,
  MenuAdmin,
  MoverEtapa,
  SeletorTemperatura,
} from "@/components/rd/detalhe-acoes"
import { DialogoPosVisita } from "@/components/rd/dialogo-pos-visita"
import { Documentos } from "@/components/rd/documentos"
import { LinhaDoTempo } from "@/components/rd/linha-do-tempo"
import { Propostas } from "@/components/rd/propostas"
import { NovaTarefa } from "@/components/rd/nova-tarefa"
import { EtapaTag, FotoImovel, Secao, Valor } from "@/components/rd/primitivos"
import { CronometroSla } from "@/components/rd/sla"
import { TarefaItem } from "@/components/rd/tarefa-item"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { hojeIso } from "@/lib/agenda"
import { exigirUsuario, pode, type UsuarioAtual } from "@/lib/auth"
import { CATEGORIAS_DOC_LEAD, FORMAS_PAGAMENTO, IDENTIFICACAO_IMOVEL, ORIGENS, PRAZOS_COMPRA, PROXIMOS_PASSOS, TEMPERATURAS, type ProximoPasso } from "@/lib/domain"
import { dentroDoExpediente } from "@/lib/expediente"
import { dataHora, dataLonga, duracao, hora, quando, reaisCurto, telefoneLegivel } from "@/lib/format"
import { contextoMensagem } from "@/lib/mensagens"
import { getEquipe, getImoveisParaSelecao, getModelos, getMotivosPerda, getOportunidade, type OportunidadeDetalhe } from "@/server/queries"

export const metadata: Metadata = { title: "Lead" }

export default function OportunidadePage(props: PageProps<"/oportunidades/[id]">) {
  return (
    <Suspense fallback={<DetalheSkeleton />}>
      {props.params.then(({ id }) => (
        <Detalhe id={id} />
      ))}
    </Suspense>
  )
}

const STATUS_VISITA = { agendada: "agendada", realizada: "realizada", cancelada: "cancelada", nao_compareceu: "não compareceu" } as const

async function Detalhe({ id }: { id: string }) {
  const u = await exigirUsuario()
  const [op, equipe, motivos, imoveis, modelos] = await Promise.all([
    getOportunidade(u, id),
    getEquipe(),
    getMotivosPerda(),
    getImoveisParaSelecao(),
    getModelos(undefined, true),
  ])
  const agora = new Date()
  const semContato = op.etapa === "novo" && !op.primeiroContatoEm
  const capa = op.imovel?.fotos[0]?.url ?? null
  const proximaVisita = op.visitas.find((v) => v.status === "agendada" && v.agendadaPara >= agora)
  const posVisita = op.visitas.find((v) => v.status === "agendada" && v.agendadaPara.getTime() < agora.getTime() - 30 * 60_000)
  const temOutras = op.outrasOportunidades.length > 0
  const outrosImoveis = imoveis.filter((i) => i.id !== op.imovelId && !op.outrasOportunidades.some((o) => o.imovelId === i.id))
  const contexto = contextoMensagem({
    lead: op.lead,
    imovel: op.imovel,
    usuario: u,
    visita: proximaVisita ? { data: dataLonga(proximaVisita.agendadaPara), hora: hora(proximaVisita.agendadaPara) } : null,
  })
  // Propostas sobem para o topo quando o card chega perto delas.
  const destacarPropostas = op.propostas.length > 0 || ["visita_realizada", "proposta", "negociacao"].includes(op.etapa)
  const secaoPropostas = (
    <Secao titulo="Propostas" contagem={op.propostas.length}>
      <Propostas
        oportunidadeId={op.id}
        propostas={op.propostas}
        valorAnunciado={op.imovel?.valorAnunciado ?? null}
        podeExcluir={pode.excluir(u)}
        hoje={hojeIso(agora)}
        bloqueio={
          !op.imovel
            ? "Defina o imóvel do card para registrar uma proposta."
            : op.etapa === "ganho" || op.etapa === "perdido"
              ? "Card fechado. Para uma nova proposta, mova o card de volta para uma etapa ativa."
              : null
        }
      />
    </Secao>
  )
  const tarefas = op.tarefas.map((t) => ({ ...t, oportunidade: null, lead: null, imovel: null }))
  const agendar = op.imovel ? (
    <AgendarVisita oportunidadeId={op.id} equipe={equipe} corretorAtual={op.corretorId} />
  ) : (
    <DefinirImovel oportunidadeId={op.id} imoveis={imoveis} gatilho={<Button variant="secondary">Definir imóvel</Button>} />
  )

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pt-4 pb-28 md:px-10 md:pt-8 md:pb-12">
      <Link href="/funil" className="inline-flex h-10 items-center gap-1.5 t-secao text-ink-3 transition-colors hover:text-ink-1">
        <ArrowLeft className="size-4" aria-hidden />
        Funil
      </Link>

      {/* Cabeçalho: quem é, em que pé está */}
      <header className="mt-3 flex flex-col gap-5 border-b border-line pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <EtapaTag etapa={op.etapa} />
            <span className="t-legenda text-ink-3">
              {ORIGENS[op.origem]}
              {op.origemDetalhe?.campanha && ` · ${op.origemDetalhe.campanha}`} · entrou há {duracao(op.entrouEm, agora)}
            </span>
          </div>
          <h1 className="t-titulo text-ink-1">{op.lead.nome}</h1>
          <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 t-corpo text-ink-2">
            <a href={`tel:${op.lead.telefone}`} className="inline-flex items-center gap-1.5 t-valor hover:text-ink-1">
              <Phone className="size-3.5 text-ink-3" aria-hidden />
              {telefoneLegivel(op.lead.telefone)}
            </a>
            {op.lead.email && (
              <a href={`mailto:${op.lead.email}`} className="inline-flex min-w-0 items-center gap-1.5 truncate hover:text-ink-1">
                <Mail className="size-3.5 text-ink-3" aria-hidden />
                {op.lead.email}
              </a>
            )}
          </p>
        </div>
        <div className="hidden flex-wrap items-center gap-2 md:flex">
          <BotaoWhatsApp oportunidadeId={op.id} telefone={op.lead.telefone} modelos={modelos} contexto={contexto} etapa={op.etapa} />
          <BotaoLigar oportunidadeId={op.id} telefone={op.lead.telefone} />
          {op.lead.email && <BotaoEmail oportunidadeId={op.id} email={op.lead.email} modelos={modelos} contexto={contexto} etapa={op.etapa} />}
          {agendar}
          <MoverEtapa id={op.id} etapa={op.etapa} nome={op.lead.nome} motivos={motivos} />
          {pode.excluir(u) && <MenuAdmin leadId={op.leadId} nome={op.lead.nome} />}
        </div>
      </header>

      {/* Próxima ação em destaque */}
      <ProximaAcao op={op} u={u} semContato={semContato} proximaVisita={proximaVisita} posVisita={posVisita} tarefa={op.tarefas[0]} agora={agora} imoveis={imoveis} />

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-10">
          {destacarPropostas && secaoPropostas}

          <Secao titulo="Linha do tempo" contagem={op.timeline.length}>
            <LinhaDoTempo
              oportunidadeId={op.id}
              mostrarImovel={temOutras}
              itens={op.timeline.map((t) => ({
                id: t.id,
                tipo: t.tipo,
                descricao: t.descricao,
                em: t.em,
                autor: t.autor,
                imovel: t.oportunidade?.imovel?.titulo ?? null,
              }))}
            />
          </Secao>

          <Secao titulo="Documentos" contagem={op.documentos.length}>
            <Documentos
              alvo={{ tipo: "lead", id: op.leadId, oportunidadeId: op.id }}
              documentos={op.documentos}
              categorias={CATEGORIAS_DOC_LEAD}
              podeEnviar
              podeExcluir={pode.excluir(u)}
              vazio="Nenhum documento do cliente ainda. Anexe a proposta assinada, documentos pessoais ou comprovantes."
            />
          </Secao>

          {!destacarPropostas && secaoPropostas}
        </div>

        <aside className="flex flex-col gap-10">
          {/* Imóvel: a foto é protagonista */}
          {op.imovel ? (
            <section className="border border-line bg-surface-2">
              <Link href={`/imoveis/${op.imovel.id}`} className="group block overflow-hidden">
                <FotoImovel src={capa} alt={op.imovel.titulo} className="aspect-[16/10] w-full transition-transform duration-500 group-hover:scale-[1.02]" />
              </Link>
              <div className="flex flex-col gap-1 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="t-secao text-ink-3">{op.imovel.codigo}</p>
                  <DefinirImovel
                    oportunidadeId={op.id}
                    imoveis={imoveis}
                    atualId={op.imovelId}
                    gatilho={
                      <Button variant="ghost" size="sm">
                        Trocar
                      </Button>
                    }
                  />
                </div>
                <Link href={`/imoveis/${op.imovel.id}`} className="t-subtitulo text-ink-1 underline-offset-4 hover:underline hover:decoration-champanhe">
                  {op.imovel.titulo}
                </Link>
                <p className="t-legenda text-ink-3">
                  {op.imovel.condominio} · {op.imovel.areaConstruida} m² · {op.imovel.suites} suítes
                </p>
                <Valor v={op.imovel.valorAnunciado} className="mt-2 text-lg text-ink-1" />
                {op.imovelIdentificadoPor && op.imovelIdentificadoPor !== "manual" && (
                  <p className="mt-1 t-legenda text-ink-3">Identificado automaticamente {IDENTIFICACAO_IMOVEL[op.imovelIdentificadoPor as keyof typeof IDENTIFICACAO_IMOVEL]}.</p>
                )}
                {(op.imovel.tourVirtualUrl || op.imovel.videoUrl) && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {op.imovel.tourVirtualUrl && (
                      <Button asChild variant="secondary" size="sm">
                        <a href={op.imovel.tourVirtualUrl} target="_blank" rel="noopener">
                          <View aria-hidden /> Tour virtual
                        </a>
                      </Button>
                    )}
                    {op.imovel.videoUrl && (
                      <Button asChild variant="secondary" size="sm">
                        <a href={op.imovel.videoUrl} target="_blank" rel="noopener">
                          <PlayCircle aria-hidden /> Vídeo
                        </a>
                      </Button>
                    )}
                  </div>
                )}
              </div>
              {(temOutras || outrosImoveis.length > 0) && (
                <div className="border-t border-line px-4 py-3">
                  <div className="flex items-center justify-between">
                    <p className="t-secao text-ink-3">Outros interesses</p>
                    <AdicionarInteresse oportunidadeId={op.id} imoveis={outrosImoveis} />
                  </div>
                  {op.outrasOportunidades.map((o) => (
                    <Link key={o.id} href={`/oportunidades/${o.id}`} className="mt-2 flex items-center gap-3 p-1 transition-colors hover:bg-surface-1">
                      <FotoImovel src={o.capa} alt="" className="h-9 w-12 shrink-0" />
                      <span className="min-w-0 flex-1 truncate text-sm text-ink-1">{o.imovel ?? "Imóvel a definir"}</span>
                      {o.valor != null && <span className="t-legenda t-valor text-ink-3">{reaisCurto(o.valor)}</span>}
                    </Link>
                  ))}
                </div>
              )}
            </section>
          ) : (
            <section className="flex flex-col gap-4 border border-dashed border-line-strong p-5">
              <p className="flex items-center gap-2 t-rotulo text-atencao">
                <HelpCircle className="size-4" aria-hidden /> Imóvel a definir
              </p>
              <p className="text-sm text-ink-2">
                Ainda não sabemos qual imóvel interessa a este lead. Pergunte no primeiro contato e defina aqui: o card ganha foto, valor e pode ter visita
                agendada.
              </p>
              <DefinirImovel oportunidadeId={op.id} imoveis={imoveis} />
            </section>
          )}

          <Secao titulo="Temperatura">
            <SeletorTemperatura id={op.id} atual={op.temperatura} />
          </Secao>

          <Secao
            titulo="Qualificação"
            acao={
              <EditarQualificacao
                q={{
                  leadId: op.leadId,
                  email: op.lead.email,
                  capacidadeCompra: op.lead.capacidadeCompra,
                  formaPagamento: op.lead.formaPagamento,
                  prazoCompra: op.lead.prazoCompra,
                  motivacao: op.lead.motivacao,
                  temPermuta: op.lead.temPermuta,
                  permutaDescricao: op.lead.permutaDescricao,
                }}
              />
            }
          >
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
              <Campo rotulo="Capacidade">
                {op.lead.capacidadeCompra ? (
                  <span className={!op.imovel ? "text-ink-1" : op.lead.capacidadeCompra >= op.imovel.valorAnunciado ? "text-ganho" : "text-atencao"}>
                    <Valor v={op.lead.capacidadeCompra} curto />
                  </span>
                ) : null}
              </Campo>
              <Campo rotulo="Pagamento">{op.lead.formaPagamento && FORMAS_PAGAMENTO[op.lead.formaPagamento]}</Campo>
              <Campo rotulo="Prazo">{op.lead.prazoCompra && PRAZOS_COMPRA[op.lead.prazoCompra]}</Campo>
              <Campo rotulo="Permuta">{op.lead.temPermuta == null ? null : op.lead.temPermuta ? "Sim" : "Não"}</Campo>
              {op.lead.temPermuta && op.lead.permutaDescricao && (
                <Campo rotulo="O que oferece" largo>
                  {op.lead.permutaDescricao}
                </Campo>
              )}
              <Campo rotulo="Motivação" largo>
                {op.lead.motivacao}
              </Campo>
            </dl>
          </Secao>

          <Secao titulo="Equipe">
            <dl className="flex flex-col gap-3">
              <div>
                <dt className="t-legenda mb-1 text-ink-3">Pré-venda responsável</dt>
                <dd>
                  <Atribuicao id={op.id} campo="responsavelId" atual={op.responsavel} equipe={equipe} podeEditar={u.papel !== "corretor"} />
                </dd>
              </div>
              <div>
                <dt className="t-legenda mb-1 text-ink-3">Corretor da visita</dt>
                <dd>
                  <Atribuicao id={op.id} campo="corretorId" atual={op.corretor} equipe={equipe} podeEditar={u.papel !== "corretor"} />
                </dd>
              </div>
            </dl>
          </Secao>

          <Secao titulo="Tarefas" contagem={tarefas.length} acao={<NovaTarefa oportunidadeId={op.id} gatilho={<Button variant="ghost" size="sm">Nova</Button>} />}>
            {tarefas.length === 0 ? (
              <p className="t-legenda text-ink-3">Nenhuma tarefa aberta. Todo lead ativo precisa de um próximo passo.</p>
            ) : (
              <ul className="pl-3">
                {tarefas.map((t) => (
                  <TarefaItem key={t.id} t={t} estado={t.venceEm < agora ? "atrasada" : "hoje"} />
                ))}
              </ul>
            )}
          </Secao>

          {op.visitas.length > 0 && (
            <Secao
              titulo="Visitas"
              contagem={op.visitas.length}
              acao={
                <Link href="/agenda" className="t-secao text-ink-3 underline decoration-pedra underline-offset-[6px] hover:text-ink-1">
                  Agenda
                </Link>
              }
            >
              <ul className="flex flex-col">
                {op.visitas.map((v) => (
                  <li key={v.id} className="flex flex-col gap-1 border-b border-line py-2.5 last:border-b-0">
                    <span className="flex items-center gap-2.5 text-sm">
                      <CalendarClock className={v.status === "agendada" ? "size-4 text-visita" : "size-4 text-ink-3"} aria-hidden />
                      <span className="t-valor text-ink-1">{dataHora(v.agendadaPara)}</span>
                      <span className="truncate text-ink-3">
                        {STATUS_VISITA[v.status]}
                        {v.conduzidaPor && ` · ${v.conduzidaPor.nome.split(" ")[0]}`}
                      </span>
                    </span>
                    {v.status === "realizada" && (v.temperatura || v.proximoPasso) && (
                      <span className="pl-6 t-legenda text-ink-3">
                        {v.temperatura && `Saiu ${TEMPERATURAS[v.temperatura].toLowerCase()}`}
                        {v.objecoes.length > 0 && ` · objeções: ${v.objecoes.join(", ").toLowerCase()}`}
                        {v.proximoPasso && ` · ${PROXIMOS_PASSOS[v.proximoPasso as ProximoPasso]?.toLowerCase()}`}
                      </span>
                    )}
                    {v.status === "agendada" && v.agendadaPara.getTime() < agora.getTime() - 30 * 60_000 && op.imovel && (
                      <span className="pl-6 pt-1">
                        <DialogoPosVisita visita={{ id: v.id, agendadaPara: v.agendadaPara, lead: op.lead.nome, imovel: op.imovel.titulo }} />
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </Secao>
          )}

          <p className="t-legenda text-ink-3">
            {op.lead.consentimentoEm
              ? `Consentimento LGPD registrado em ${dataHora(op.lead.consentimentoEm)} · ${op.lead.consentimentoOrigem}.`
              : "Sem registro de consentimento LGPD."}
          </p>
        </aside>
      </div>

      {/* Ações ao alcance do polegar (celular) */}
      <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 border-t border-line bg-[color-mix(in_oklab,var(--bg)_92%,transparent)] px-3 py-2 backdrop-blur-md md:hidden">
        <div className="mx-auto flex max-w-md items-center gap-2">
          <BotaoWhatsApp oportunidadeId={op.id} telefone={op.lead.telefone} modelos={modelos} contexto={contexto} etapa={op.etapa} className="flex-1 [&>button:first-child]:flex-1" />
          <BotaoLigar oportunidadeId={op.id} telefone={op.lead.telefone} somenteIcone />
          {op.imovel ? (
            <AgendarVisita
              oportunidadeId={op.id}
              equipe={equipe}
              corretorAtual={op.corretorId}
              gatilho={
                <Button variant="secondary" size="icon" aria-label="Agendar visita">
                  <CalendarPlus aria-hidden />
                </Button>
              }
            />
          ) : null}
          <MoverEtapa id={op.id} etapa={op.etapa} nome={op.lead.nome} motivos={motivos} compacto />
          {pode.excluir(u) && <MenuAdmin leadId={op.leadId} nome={op.lead.nome} />}
        </div>
      </div>
    </main>
  )
}

function ProximaAcao({
  op,
  u,
  semContato,
  proximaVisita,
  posVisita,
  tarefa,
  agora,
  imoveis,
}: {
  op: OportunidadeDetalhe
  u: UsuarioAtual
  semContato: boolean
  proximaVisita: OportunidadeDetalhe["visitas"][number] | undefined
  posVisita: OportunidadeDetalhe["visitas"][number] | undefined
  tarefa: OportunidadeDetalhe["tarefas"][number] | undefined
  agora: Date
  imoveis: Parameters<typeof DefinirImovel>[0]["imoveis"]
}) {
  let titulo: React.ReactNode
  let detalhe: React.ReactNode
  let acao: React.ReactNode = null
  let tom = "border-t-champanhe"
  if (semContato) {
    tom = "border-t-sla"
    titulo = "Fazer o primeiro contato"
    detalhe = dentroDoExpediente(agora) ? (
      <span className="flex items-center gap-3">
        <CronometroSla entrouEm={op.entrouEm} primeiroContatoEm={null} variante="grande" />
        <span className="t-legenda text-ink-3">de expediente sem resposta · meta: 5 min</span>
      </span>
    ) : (
      <span className="flex items-center gap-1.5 text-fria">
        <MoonStar className="size-4" aria-hidden /> Chegou fora do expediente. Responda assim que abrir — ou agora, se puder.
      </span>
    )
  } else if (posVisita && op.imovel) {
    tom = "border-t-champanhe"
    titulo = "Registrar como foi a visita"
    detalhe = <span className="text-ink-2">Visita de {dataHora(posVisita.agendadaPara)}. Temperatura, objeções e próximo passo geram os follow-ups.</span>
    acao = <DialogoPosVisita visita={{ id: posVisita.id, agendadaPara: posVisita.agendadaPara, lead: op.lead.nome, imovel: op.imovel.titulo }} />
  } else if (!op.imovel) {
    tom = "border-t-champanhe"
    titulo = "Definir o imóvel de interesse"
    detalhe = <span className="text-ink-2">Sem o imóvel, o card não mostra valor nem pode ter visita agendada.</span>
    acao = <DefinirImovel oportunidadeId={op.id} imoveis={imoveis} />
  } else if (tarefa) {
    const atrasada = tarefa.venceEm < agora
    tom = atrasada ? "border-t-sla" : "border-t-champanhe"
    titulo = tarefa.titulo
    detalhe = (
      <span className={atrasada ? "text-sla" : "text-ink-2"}>
        {atrasada ? "Atrasada · venceu " : "Vence "}
        {quando(tarefa.venceEm, agora)} · {tarefa.responsavel.id === u.id ? "com você" : `com ${tarefa.responsavel.nome.split(" ")[0]}`}
      </span>
    )
  } else if (proximaVisita) {
    tom = "border-t-visita"
    titulo = "Visita agendada"
    detalhe = (
      <span className="text-visita">
        {quando(proximaVisita.agendadaPara, agora)} com {proximaVisita.conduzidaPor?.nome}
      </span>
    )
  } else if (["ganho", "perdido"].includes(op.etapa)) {
    tom = op.etapa === "ganho" ? "border-t-ganho" : "border-t-line-strong"
    titulo = op.etapa === "ganho" ? "Negócio fechado" : "Fora do funil"
    detalhe = <span className="text-ink-3">{op.etapa === "perdido" ? `Motivo: ${op.motivoPerda}` : "Parabéns ao time."}</span>
  } else {
    titulo = "Sem próximo passo definido"
    detalhe = <span className="text-ink-3">Lead sem tarefa esfria. Crie o próximo follow-up.</span>
    acao = <NovaTarefa oportunidadeId={op.id} />
  }

  return (
    <section aria-label="Próxima ação" className={`mt-6 flex flex-col gap-4 border border-line bg-surface-2 p-5 sm:flex-row sm:items-center sm:justify-between ${tom}`}>
      <div className="min-w-0">
        <p className="t-rotulo mb-2 text-champanhe-ink">Próxima ação</p>
        <p className="text-lg font-semibold leading-snug text-ink-1">{titulo}</p>
        <div className="mt-1.5 text-sm">{detalhe}</div>
      </div>
      {acao}
    </section>
  )
}

function Campo({ rotulo, children, largo }: { rotulo: string; children: React.ReactNode; largo?: boolean }) {
  return (
    <div className={largo ? "col-span-2" : undefined}>
      <dt className="t-legenda mb-0.5 text-ink-3">{rotulo}</dt>
      <dd className="text-sm text-ink-1">{children || <span className="text-ink-3">—</span>}</dd>
    </div>
  )
}

function DetalheSkeleton() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 pt-6 md:px-10 md:pt-10" aria-busy="true" aria-label="Carregando lead">
      <Skeleton className="h-3 w-16" />
      <Skeleton className="mt-6 h-5 w-48" />
      <Skeleton className="mt-3 h-12 w-80 max-w-full" />
      <Skeleton className="mt-8 h-24 w-full" />
      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-3">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
        <Skeleton className="aspect-[16/10] w-full" />
      </div>
    </main>
  )
}

