"use client"

import { cn } from "cn"
import { Check, HelpCircle, LoaderCircle, Paperclip, Plus } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { IconeWhatsApp } from "@/components/rd/acoes-contato"
import { CardOportunidade } from "@/components/rd/card-oportunidade"
import { Documentos } from "@/components/rd/documentos"
import { BlocoCodigo } from "@/components/rd/integracoes"
import { Logo } from "@/components/rd/logo"
import { Avatar, EtapaTag, FotoImovel, Secao, TemperaturaTag, Valor } from "@/components/rd/primitivos"
import { CronometroSla, useAgora, useMontado } from "@/components/rd/sla"
import { Vazio } from "@/components/rd/vazio"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { CATEGORIAS_DOC_IMOVEL } from "@/lib/domain"
import type { CardFunil, DocumentoItem } from "@/server/queries"

const MARCA = [
  ["Grafite", "#0D0E10", "fundo do escuro, texto do claro"],
  ["Carvão", "#1A1C1F", "cards no escuro"],
  ["Pedra", "#9A9488", "legendas no escuro"],
  ["Névoa", "#C9C6C0", "texto de apoio no escuro"],
  ["Marfim", "#F2EFEA", "fundo do claro, texto do escuro"],
  ["Champanhe", "#B59E7A", "acento: ação, foco, seleção (≤ 5%)"],
] as const

const PROPOSITO = [
  ["--bg", "Tela"],
  ["--surface-1", "Faixas, colunas"],
  ["--surface-2", "Cards"],
  ["--surface-3", "Popovers, modais"],
  ["--ink-1", "Texto principal"],
  ["--ink-2", "Texto de apoio"],
  ["--ink-3", "Legendas"],
  ["--line", "Divisórias"],
  ["--line-strong", "Bordas de controle"],
  ["--brand", "Ação principal"],
] as const

const SEMANTICAS = [
  ["--sla", "Erro · SLA estourado · atraso", "Funcional de sistema (BRAND 4.2), dessaturado."],
  ["--atencao", "Alerta · SLA perto de estourar", "Alerta = Champanhe, como manda a marca."],
  ["--quente", "Lead quente", "Champanhe: o acento marca o que pede atenção."],
  ["--morna", "Lead morno", "Névoa: neutro."],
  ["--fria", "Lead frio · fora do expediente", "Pedra: o mais apagado."],
  ["--visita", "Visita hoje", "Marfim com ícone: destaque sem cor nova."],
  ["--ganho", "Ganho", "Sucesso funcional (BRAND 4.2), dessaturado."],
  ["--perdido", "Perdido", "Pedra: perda não grita."],
] as const

function Amostra({ v, nome, uso }: { v: string; nome: string; uso: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="size-10 shrink-0 rounded-sm border border-line" style={{ background: `var(${v})` }} />
      <span className="min-w-0">
        <span className="block font-mono text-xs text-ink-1">{v}</span>
        <span className="block t-legenda text-ink-3">
          {nome}
          {uso && ` · ${uso}`}
        </span>
      </span>
    </div>
  )
}

function Painel({ claro, children }: { claro?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn("rounded-lg border border-line bg-bg p-5 text-ink-1", claro && "tema-claro")}>
      <p className="t-secao mb-4 text-ink-3">{claro ? "Modo claro · marfim" : "Modo escuro · grafite"}</p>
      {children}
    </div>
  )
}

function cardExemplo(agora: number, parcial: Partial<CardFunil> & { minutos?: number }): CardFunil {
  return {
    id: String(parcial.minutos ?? 0) + (parcial.etapa ?? "") + (parcial.temperatura ?? ""),
    etapa: "qualificado",
    etapaDesde: new Date(agora - 3 * 86_400_000),
    temperatura: "morna",
    entrouEm: new Date(agora - (parcial.minutos ?? 60 * 24 * 5) * 60_000),
    primeiroContatoEm: new Date(agora - 60 * 24 * 4 * 60_000),
    origem: "meta_form",
    motivoPerda: null,
    lead: { id: "x", nome: "Helena Prado", telefone: "+5565999990000" },
    imovel: { id: "y", titulo: "Casa Supremo Itália", codigo: "SUP-ITA-14", condominio: "Supremo Itália", valor: 2_800_000, capa: "/fotos/supremo-fachada.svg" },
    responsavel: { id: "z", nome: "Luana Siqueira" },
    proximaVisita: null,
    tarefaAtrasada: false,
    posVisitaPendente: false,
    ...parcial,
  }
}

export function Vitrine() {
  const agora = useAgora(60_000)
  const montado = agora != null
  const t = agora?.getTime() ?? 0
  const [feito, setFeito] = useState(false)

  return (
    <div className="mt-12 flex flex-col gap-16">
      {/* ─── Marca ─── */}
      <Secao titulo="Marca">
        <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
          <div className="flex flex-col gap-4 rounded-lg border border-line p-6">
            <Logo className="h-12 self-start" />
            <Logo variante="simbolo" className="h-10 self-start" />
            <p className="t-legenda text-ink-3">Logo oficial: versão para fundo escuro no tema escuro e para fundo claro no claro.</p>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {MARCA.map(([n, hex, uso]) => (
              <div key={n}>
                <div className="aspect-[3/2] rounded-sm border border-line" style={{ background: hex }} />
                <p className="mt-2 text-sm font-semibold text-ink-1">{n}</p>
                <p className="font-mono text-xs text-ink-3">{hex}</p>
                <p className="t-legenda text-ink-3">{uso}</p>
              </div>
            ))}
          </div>
        </div>
      </Secao>

      {/* ─── Cores de propósito ─── */}
      <Secao titulo="Cores de propósito">
        <div className="grid gap-4 lg:grid-cols-2">
          {[false, true].map((claro) => (
            <Painel key={String(claro)} claro={claro}>
              <div className="grid gap-3 sm:grid-cols-2">
                {PROPOSITO.map(([v, n]) => (
                  <Amostra key={v} v={v} nome={n} uso="" />
                ))}
              </div>
            </Painel>
          ))}
        </div>
      </Secao>

      <Secao titulo="Cores semânticas · significado fixo">
        <div className="grid gap-4 lg:grid-cols-2">
          {[false, true].map((claro) => (
            <Painel key={String(claro)} claro={claro}>
              <div className="flex flex-col gap-3">
                {SEMANTICAS.map(([v, n, uso]) => (
                  <Amostra key={v} v={v} nome={n} uso={uso} />
                ))}
              </div>
            </Painel>
          ))}
        </div>
        <p className="t-legenda text-ink-3">
          Regra: só a paleta da marca mais erro e sucesso dessaturados. Cor só quando significa algo. Nada de verde do WhatsApp: o botão usa o
          estilo primário com o ícone.
        </p>
      </Secao>

      {/* ─── Tipografia ─── */}
      <Secao titulo="Tipografia">
        <div className="flex flex-col divide-y divide-line">
          {(
            [
              ["t-display", "Cormorant 400 itálico · 30→44 · só frases curtas", "Bom te ver de volta."],
              ["t-titulo", "Montserrat 600 · caixa alta · 0,16em · 28→44", "Funil"],
              ["t-subtitulo", "Montserrat 600 · caixa alta · 0,25em · 13", "Casa Supremo Itália"],
              ["t-rotulo", "Montserrat 400 · caixa alta · 0,45em · 11 · Champanhe", "Aguardando primeiro contato"],
              ["t-secao", "Montserrat 400 · caixa alta · 0,2em · 11 · legendas e rótulos de UI", "Meta · formulário"],
              ["t-corpo", "Montserrat 300 no escuro / 400 no claro · 15/24", "Atendeu na hora. Quer visitar no sábado com a esposa."],
              ["t-legenda", "Montserrat 400 · 12/16", "Meta · formulário · entrou há 15 minutos"],
              ["t-valor text-2xl", "Montserrat 600 · números tabulares", "R$ 2.800.000"],
              ["t-kpi", "Cormorant 400 · Champanhe · números de destaque", "R$ 2.800.000"],
            ] as const
          ).map(([cls, spec, ex]) => (
            <div key={cls} className="grid gap-2 py-4 sm:grid-cols-[220px_1fr] sm:items-baseline">
              <div>
                <p className="font-mono text-xs text-champanhe-ink">.{cls.split(" ")[0]}</p>
                <p className="t-legenda text-ink-3">{spec}</p>
              </div>
              <p className={cn(cls, "text-ink-1")}>{ex}</p>
            </div>
          ))}
        </div>
      </Secao>

      {/* ─── Espaço, raio, elevação ─── */}
      <Secao titulo="Espaço, raio e elevação">
        <div className="grid gap-8 lg:grid-cols-3">
          <div>
            <p className="t-legenda mb-3 text-ink-3">Base 8 px · 8 · 16 · 24 · 32 · 48 · 64</p>
            <div className="flex items-end gap-2">
              {[8, 16, 24, 32, 48, 64].map((n) => (
                <div key={n} className="flex flex-col items-center gap-1">
                  <span className="bg-champanhe" style={{ width: n, height: n }} />
                  <span className="t-legenda t-valor text-ink-3">{n}</span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <p className="t-legenda mb-3 text-ink-3">Cantos retos: raio 0 em tudo (BRAND, regra 7)</p>
            <div className="flex items-end gap-3">
              {[
                ["0", ""],
              ].map(([n, c]) => (
                <div key={n} className={cn("flex size-14 items-end justify-center border border-line-strong bg-surface-2 pb-1 t-legenda text-ink-3", c)}>
                  {n}
                </div>
              ))}
            </div>
          </div>
          <div>
            <p className="t-legenda mb-3 text-ink-3">Elevação sem sombra: Carvão sobre Grafite + borda branca 8–14%</p>
            <div className="flex items-end gap-3">
              {["bg-surface-1", "bg-surface-2 shadow-1", "bg-surface-3 shadow-2", "bg-surface-3 shadow-3"].map((c, i) => (
                <div key={c} className={cn("flex size-14 items-end justify-center rounded-lg border border-line pb-1 t-legenda text-ink-3", c)}>
                  {i}
                </div>
              ))}
            </div>
          </div>
        </div>
      </Secao>

      {/* ─── Botões ─── */}
      <Secao titulo="Botões">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary">
            <Plus aria-hidden />
            Primária
          </Button>
          <Button variant="secondary">Secundária</Button>
          <Button variant="ghost">Fantasma</Button>
          <Button variant="danger">Destrutiva</Button>
          <Button variant="whatsapp">
            <IconeWhatsApp />
            WhatsApp
          </Button>
          <Button variant="link">Link</Button>
          <Button variant="primary" disabled>
            <LoaderCircle className="animate-spin" aria-hidden />
            Salvando…
          </Button>
          <Button variant="secondary" disabled>
            Desabilitada
          </Button>
          <Button variant="secondary" size="icon" aria-label="Adicionar">
            <Plus aria-hidden />
          </Button>
        </div>
        <p className="t-legenda text-ink-3">Uma única primária por tela: contorno Champanhe que se preenche no hover. Caixa alta com tracking. Toque mínimo de 44 px.</p>
      </Secao>

      {/* ─── Campos ─── */}
      <Secao titulo="Campos">
        <div className="grid max-w-3xl gap-5 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="ex1">Padrão</Label>
            <Input id="ex1" placeholder="(65) 99999-0000" />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="ex2">Com erro</Label>
            <Input id="ex2" aria-invalid defaultValue="6599" />
            <p className="t-legenda text-sla">Telefone inválido. Use DDD + número.</p>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="ex3">Desabilitado</Label>
            <Input id="ex3" disabled defaultValue="SUP-ITA-14" />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="ex4">Texto longo</Label>
            <Textarea id="ex4" placeholder="Resultado da ligação…" className="min-h-16" />
          </div>
        </div>
      </Secao>

      {/* ─── Badges e sinais ─── */}
      <Secao titulo="Badges, etapas e sinais">
        <div className="flex flex-wrap items-center gap-2">
          <EtapaTag etapa="novo" />
          <EtapaTag etapa="negociacao" />
          <EtapaTag etapa="nutricao" />
          <EtapaTag etapa="ganho" />
          <EtapaTag etapa="perdido" />
          <Badge variant="sla">SLA estourado</Badge>
          <Badge variant="atencao">Atenção</Badge>
          <Badge variant="visita">Visita hoje</Badge>
          <TemperaturaTag t="quente" />
          <TemperaturaTag t="morna" />
          <TemperaturaTag t="fria" />
        </div>
        <div className="flex flex-wrap items-center gap-6">
          <span className="flex items-center gap-2">
            <Avatar nome="Luana Siqueira" tamanho="sm" />
            <Avatar nome="Bianca Rocha" />
            <Avatar nome="Marcos Teles" tamanho="lg" />
          </span>
          <Valor v={2_800_000} className="text-ink-1" />
          <Valor v={12_900_000} curto className="text-ink-1" />
        </div>
      </Secao>

      {/* ─── Cronômetro de SLA ─── */}
      <Secao titulo="Cronômetro de SLA · urgência por cor">
        {montado ? (
          <div className="flex flex-wrap items-center gap-8">
            {[
              [1, "Até 3 min · neutro"],
              [4, "3 a 5 min · atenção"],
              [12, "Acima de 5 min · estourado, pulsa"],
            ].map(([m, r]) => (
              <div key={m} className="flex flex-col gap-1">
                <CronometroSla entrouEm={new Date(t - (m as number) * 60_000)} primeiroContatoEm={null} variante="grande" />
                <span className="t-legenda text-ink-3">{r}</span>
              </div>
            ))}
          </div>
        ) : (
          <Skeleton className="h-12 w-72" />
        )}
        <p className="t-legenda text-ink-3">
          Conta só tempo de expediente (seg–sex, 8h–18h, Cuiabá). Lead que chega fora do expediente mostra a lua e a hora em que o SLA começa.
        </p>
      </Secao>

      {/* ─── Card do Kanban ─── */}
      <Secao titulo="Card do funil · estados">
        {montado ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4">
            {[
              ["Padrão", cardExemplo(t, {})],
              ["SLA estourado, sem dono", cardExemplo(t, { etapa: "novo", primeiroContatoEm: null, minutos: 9, responsavel: null, temperatura: null, lead: { id: "a", nome: "Marcelo Andrade", telefone: "" } })],
              ["Visita hoje · quente", cardExemplo(t, { etapa: "visita_agendada", temperatura: "quente", proximaVisita: new Date(t + 2 * 3_600_000), imovel: { id: "b", titulo: "Casa Alphaville Cuiabá II", codigo: "ALP", condominio: "Alphaville Cuiabá II", valor: 6_500_000, capa: "/fotos/alphaville-fachada.svg" } })],
              ["Tarefa atrasada · fria", cardExemplo(t, { temperatura: "fria", tarefaAtrasada: true })],
            ].map(([rotulo, c]) => (
              <div key={rotulo as string} className="flex flex-col gap-2">
                <span className="t-legenda text-ink-3">{rotulo as string}</span>
                <CardOportunidade c={c as CardFunil} />
              </div>
            ))}
            <div className="flex flex-col gap-2">
              <span className="t-legenda text-ink-3">Arrastando</span>
              <CardOportunidade c={cardExemplo(t, {})} arrastando />
            </div>
            <div className="flex flex-col gap-2">
              <span className="t-legenda text-ink-3">Compacto (Ganho / Perdido / Nutrição)</span>
              <CardOportunidade c={cardExemplo(t, { etapa: "perdido", motivoPerda: "Comprou outro imóvel" })} compacto />
            </div>
            <div className="flex flex-col gap-2">
              <span className="t-legenda text-ink-3">Imóvel a definir (chegou sem pista)</span>
              <CardOportunidade
                c={cardExemplo(t, { etapa: "novo", imovel: null, primeiroContatoEm: null, minutos: 2, responsavel: null, temperatura: null, lead: { id: "c", nome: "Rafael Couto", telefone: "" } })}
              />
            </div>
            <div className="flex flex-col gap-2">
              <span className="t-legenda text-ink-3">Pós-visita pendente</span>
              <CardOportunidade c={cardExemplo(t, { etapa: "visita_agendada", temperatura: "quente", posVisitaPendente: true })} />
            </div>
          </div>
        ) : (
          <Skeleton className="h-28 w-full" />
        )}
      </Secao>

      {/* ─── Tarefa ─── */}
      <Secao titulo="Tarefa · conclusão">
        <ul className="max-w-xl pl-3">
          <li className="relative flex items-center gap-3 border-b border-line py-2 before:absolute before:inset-y-3 before:-left-3 before:w-0.5 before:bg-sla">
            <span className="flex size-5 items-center justify-center border border-sla" />
            <span>
              <span className="block text-sm font-medium text-ink-1">Follow-up pós-visita (D+1)</span>
              <span className="t-legenda t-valor text-sla">Ontem 10:00</span>
            </span>
          </li>
          <li className="flex items-center gap-3 py-2">
            <button onClick={() => setFeito(!feito)} className="-m-1.5 flex size-11 items-center justify-center" aria-pressed={feito} aria-label="Alternar exemplo">
              <span className={cn("flex size-5 items-center justify-center border transition-all duration-200", feito ? "animate-concluir border-champanhe bg-champanhe text-grafite" : "border-ink-3")}>
                <Check className={cn("size-3.5", feito ? "opacity-100" : "opacity-0")} strokeWidth={2.5} aria-hidden />
              </span>
            </button>
            <span>
              <span className={cn("block text-sm font-medium transition-colors", feito ? "text-ink-3 line-through" : "text-ink-1")}>Clique no círculo para ver a conclusão</span>
              <span className="t-legenda t-valor text-ink-3">Hoje 15:00</span>
            </span>
          </li>
        </ul>
      </Secao>

      {/* ─── Feedback ─── */}
      <Secao titulo="Toasts, modal e carregamento">
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => toast("Conversa registrada no histórico")}>
            Toast neutro
          </Button>
          <Button variant="secondary" onClick={() => toast.success("Lead cadastrado", { description: "O cronômetro de SLA já está correndo." })}>
            Toast de sucesso
          </Button>
          <Button variant="secondary" onClick={() => toast.error("Outra pessoa já assumiu esse lead.")}>
            Toast de erro
          </Button>
          <Button variant="secondary" onClick={() => toast("Tarefa concluída", { action: { label: "Desfazer", onClick: () => {} } })}>
            Toast com ação
          </Button>
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="secondary">Abrir modal</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Modal / folha inferior</DialogTitle>
                <DialogDescription>No celular, vira uma folha que sobe de baixo, ao alcance do polegar. No desktop, centraliza.</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="primary">Entendi</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
        <div className="grid max-w-xl gap-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      </Secao>

      {/* ─── Estados vazios ─── */}
      <Secao titulo="Estados vazios · sempre com ação sugerida">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-lg border border-line">
            <Vazio ilustracao="tarefas" titulo="Dia livre de pendências" texto="Bom momento para revisar os leads em nutrição." acao={<Button variant="secondary" size="sm">Abrir o funil</Button>} />
          </div>
          <div className="rounded-lg border border-line">
            <Vazio ilustracao="busca" titulo="Nenhum lead encontrado" texto="Confira a grafia ou busque pelo telefone." acao={<Button variant="ghost" size="sm">Limpar filtros</Button>} />
          </div>
          <div className="rounded-lg border border-line">
            <Vazio ilustracao="imoveis" titulo="Cadastre o primeiro imóvel" texto="Cada lead fica vinculado a um imóvel." acao={<Button variant="primary" size="sm">Novo imóvel</Button>} />
          </div>
        </div>
      </Secao>

      <Secao titulo="Foto do imóvel · com e sem imagem">
        <div className="grid max-w-xl grid-cols-2 gap-3">
          <FotoImovel src="/fotos/florais-piscina.svg" alt="Piscina" className="aspect-[4/3] rounded-sm" />
          <FotoImovel src={null} alt="Sem foto" className="aspect-[4/3] rounded-sm" />
        </div>
      </Secao>

      <PadroesFase2 />

      <Secao titulo="Atalhos de teclado (desktop)">
        <dl className="grid max-w-md grid-cols-[100px_1fr] gap-y-2 text-sm">
          {[
            ["g 1 … 7", "Hoje, Funil, Agenda, Leads, Imóveis, Propostas, Painel"],
            ["n", "Novo lead"],
            ["/", "Buscar na página"],
            ["Ctrl+Enter", "Registrar na linha do tempo"],
            ["Espaço", "Pegar/soltar card focado no Kanban"],
          ].map(([k, v]) => (
            <div key={k} className="contents">
              <dt>
                <kbd className="rounded-xs border border-line-strong px-1.5 py-0.5 font-mono text-xs text-ink-1">{k}</kbd>
              </dt>
              <dd className="text-ink-2">{v}</dd>
            </div>
          ))}
        </dl>
      </Secao>
    </div>
  )
}

/* ─── Fase 2 ──────────────────────────────────────────────────────────── */

const ESTADOS_VISITA = [
  ["border-l-visita", "Agendada"],
  ["border-l-atencao", "Pós-visita pendente"],
  ["border-l-ganho", "Realizada"],
  ["border-l-sla", "Não compareceu"],
  ["border-l-line-strong", "Cancelada"],
] as const

const DOCS_EXEMPLO: DocumentoItem[] = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    categoria: "planta",
    nome: "Planta do térreo.pdf",
    mime: "application/pdf",
    tamanho: 1_840_000,
    criadoEm: new Date("2026-10-02T14:00:00Z"),
    enviadoPor: "Luana Siqueira",
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    categoria: "memorial",
    nome: "Memorial descritivo.docx",
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    tamanho: 312_000,
    criadoEm: new Date("2026-09-28T13:00:00Z"),
    enviadoPor: "Renato Dávila",
  },
]

const cartaoEscolha =
  "relative overflow-hidden rounded-lg border border-line bg-surface-2 text-left transition-[border-color,box-shadow] hover:border-line-strong aria-checked:border-champanhe aria-checked:shadow-[0_0_0_1px_var(--accent)]"

function PadroesFase2() {
  const [origem, setOrigem] = useState("whatsapp")
  const [imovel, setImovel] = useState<"sup" | "nao_sei">("sup")
  const montado = useMontado() // as datas da lista dependem do dia de hoje
  return (
    <Secao titulo="Fase 2 · escolhas, agenda e documentos">
      <div className="grid gap-10 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <span className="t-legenda text-ink-3">Escolha por chips</span>
          <div role="radiogroup" aria-label="Origem (exemplo)" className="flex flex-wrap gap-1.5">
            {(
              [
                ["meta_form", "Meta · formulário"],
                ["whatsapp", "WhatsApp"],
                ["indicacao", "Indicação"],
              ] as const
            ).map(([k, v]) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={origem === k}
                onClick={() => setOrigem(k)}
                className="h-10 rounded-xs border border-line px-3 text-[0.8125rem] text-ink-2 transition-colors hover:border-line-strong aria-checked:border-champanhe aria-checked:bg-champanhe-soft aria-checked:text-ink-1 md:h-9"
              >
                {v}
              </button>
            ))}
          </div>
          <span className="mt-3 t-legenda text-ink-3">Reconhecimento automático</span>
          <p className="t-legenda text-ink-3">
            <Check className="mr-1 inline size-3.5 align-[-2px] text-champanhe-ink" strokeWidth={2.5} aria-hidden />
            Reconhecido pelo código <span className="text-ink-1">“SUP-ITA-14”</span>.
          </p>
        </div>

        <div className="flex flex-col gap-3">
          <span className="t-legenda text-ink-3">Escolha com foto · “Ainda não sei”</span>
          <div role="radiogroup" aria-label="Imóvel (exemplo)" className="grid max-w-md grid-cols-2 gap-3">
            <button type="button" role="radio" aria-checked={imovel === "sup"} aria-label="Casa Supremo Itália" onClick={() => setImovel("sup")} className={cartaoEscolha}>
              <FotoImovel src="/fotos/supremo-fachada.svg" alt="" className="aspect-[16/10] w-full" />
              <span className="block p-3">
                <span className="block truncate text-sm font-semibold text-ink-1">Casa Supremo Itália</span>
                <Valor v={2_800_000} curto className="t-legenda text-ink-2" />
              </span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={imovel === "nao_sei"}
              aria-label="Ainda não sei"
              onClick={() => setImovel("nao_sei")}
              className={cn(cartaoEscolha, "border-dashed")}
            >
              <span className="flex aspect-[16/10] w-full items-center justify-center bg-surface-1 text-ink-3">
                <HelpCircle className="size-7" strokeWidth={1.25} aria-hidden />
              </span>
              <span className="block p-3">
                <span className="block text-sm font-semibold text-ink-1">Ainda não sei</span>
                <span className="block truncate t-legenda text-ink-3">Imóvel a definir</span>
              </span>
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <span className="t-legenda text-ink-3">Agenda · a cor diz o estado da visita, em todas as visões</span>
          <ul className="flex max-w-md flex-col gap-2">
            {ESTADOS_VISITA.map(([borda, rotulo]) => (
              <li key={rotulo} className={cn("border border-l-2 border-line bg-surface-2 px-3 py-2 text-sm text-ink-2", borda)}>
                <span className="t-valor text-ink-1">10:00</span> · {rotulo}
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col gap-3">
          <span className="t-legenda text-ink-3">Documentos e área de envio</span>
          {montado ? (
            <Documentos alvo={{ tipo: "imovel", id: "exemplo" }} documentos={DOCS_EXEMPLO} categorias={CATEGORIAS_DOC_IMOVEL} podeEnviar={false} podeExcluir={false} vazio="" />
          ) : (
            <Skeleton className="h-24 w-full" />
          )}
          <div aria-hidden className="flex min-h-14 items-center justify-center gap-2 border border-dashed border-line-strong px-3 t-secao text-ink-3">
            <Paperclip className="size-4" />
            Anexar arquivo
          </div>
          <span className="mt-3 t-legenda text-ink-3">Código técnico · só em Integrações</span>
          <BlocoCodigo texto="https://seu-dominio/api/webhooks/leads" />
        </div>
      </div>
    </Secao>
  )
}
