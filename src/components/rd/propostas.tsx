"use client"

import { cn } from "cn"
import { FileText, Plus, Trash2 } from "lucide-react"
import { useState, useTransition } from "react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import type { FormaPagamento, PropostaStatus } from "@/db/schema"
import { FORMAS_PAGAMENTO, PROPOSTA_EM_ABERTO, STATUS_PROPOSTA, textoComparacao } from "@/lib/domain"
import { dataCurta, lerNumero, reais } from "@/lib/format"
import { criarProposta, excluirProposta, responderPropostaAcao } from "@/server/acoes/propostas"

export type PropostaItem = {
  id: string
  valor: number
  valorAnunciado: number
  formaPagamento: FormaPagamento | null
  entrada: number | null
  valorPermuta: number | null
  permutaDescricao: string | null
  condicoes: string | null
  validaAte: string | null
  status: PropostaStatus
  valorContraproposta: number | null
  valorFechado: number | null
  motivoRecusa: string | null
  criadoEm: Date
  criadoPor: { nome: string } | null
}

const VARIANTE: Record<PropostaStatus, "atencao" | "marca" | "ganho" | "sla" | "perdido"> = {
  aberta: "atencao",
  contraproposta: "marca",
  aceita: "ganho",
  recusada: "sla",
  cancelada: "perdido",
  substituida: "perdido",
}

const pill =
  "min-h-10 border border-line px-3 text-[0.8125rem] text-ink-2 transition-colors hover:border-line-strong aria-pressed:border-champanhe aria-pressed:bg-champanhe-soft aria-pressed:text-ink-1 md:min-h-9"

const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`

/** Prévia do valor digitado: "R$ 2.650.000 · 5,4% abaixo do anunciado". */
function Previa({ valor, anunciado }: { valor: number | undefined; anunciado: number | null }) {
  if (!valor) return null
  return (
    <p aria-live="polite" className="t-legenda text-ink-3">
      <span className="t-valor text-ink-1">{reais(valor)}</span>
      {anunciado ? ` · ${textoComparacao(valor, anunciado)} (${reais(anunciado)})` : ""}
    </p>
  )
}

/*
 * Propostas do card: a que está em jogo no topo, com as respostas do proprietário
 * (contraproposta, aceite, recusa) e o PDF para enviar. As antigas ficam como histórico.
 */
export function Propostas({
  oportunidadeId,
  propostas,
  valorAnunciado,
  bloqueio,
  podeExcluir,
  hoje,
}: {
  oportunidadeId: string
  propostas: PropostaItem[]
  valorAnunciado: number | null
  bloqueio: string | null
  podeExcluir: boolean
  hoje: string
}) {
  const emJogo = propostas.some((p) => PROPOSTA_EM_ABERTO.includes(p.status))
  return (
    <div className="flex flex-col gap-3">
      {propostas.length === 0 ? (
        <p className="t-legenda text-ink-3">Nenhuma proposta ainda. Registre aqui a proposta do cliente: o card vai para a etapa Proposta e o corretor recebe a tarefa de cobrar o retorno.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {propostas.map((p) => (
            <ItemProposta key={p.id} p={p} podeExcluir={podeExcluir} hoje={hoje} />
          ))}
        </ul>
      )}
      {bloqueio ? (
        <p className="t-legenda text-ink-3">{bloqueio}</p>
      ) : (
        <NovaProposta oportunidadeId={oportunidadeId} valorAnunciado={valorAnunciado} substitui={emJogo} />
      )}
    </div>
  )
}

function ItemProposta({ p, podeExcluir, hoje }: { p: PropostaItem; podeExcluir: boolean; hoje: string }) {
  const [, iniciar] = useTransition()
  const emJogo = PROPOSTA_EM_ABERTO.includes(p.status)
  const vencida = emJogo && p.validaAte != null && p.validaAte < hoje
  const detalhes: [string, string][] = [
    ...(p.formaPagamento ? [["Pagamento", FORMAS_PAGAMENTO[p.formaPagamento]] as [string, string]] : []),
    ...(p.entrada ? [["Entrada", reais(p.entrada)] as [string, string]] : []),
    ...(p.valorPermuta ? [["Permuta", `${reais(p.valorPermuta)}${p.permutaDescricao ? ` · ${p.permutaDescricao}` : ""}`] as [string, string]] : []),
    ...(p.validaAte ? [["Validade", dataBr(p.validaAte)] as [string, string]] : []),
  ]
  return (
    <li className={cn("flex flex-col gap-3 border border-line bg-surface-2 p-4", !emJogo && p.status !== "aceita" && "opacity-70")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="t-valor text-xl text-ink-1">{reais(p.valor)}</p>
          <p className="t-legenda text-ink-3">
            {textoComparacao(p.valor, p.valorAnunciado)} · anunciado {reais(p.valorAnunciado)}
          </p>
        </div>
        <Badge variant={vencida ? "sla" : VARIANTE[p.status]} className="shrink-0">
          {vencida ? "Validade vencida" : STATUS_PROPOSTA[p.status]}
        </Badge>
      </div>

      {p.valorContraproposta != null && (
        <p className="text-sm text-ink-2">
          Contraproposta do proprietário: <span className="t-valor text-ink-1">{reais(p.valorContraproposta)}</span>{" "}
          <span className="t-legenda text-ink-3">({textoComparacao(p.valorContraproposta, p.valorAnunciado)})</span>
        </p>
      )}
      {p.valorFechado != null && (
        <p className="text-sm text-ink-2">
          Fechado em <span className="t-valor text-ganho">{reais(p.valorFechado)}</span>
        </p>
      )}
      {p.motivoRecusa && <p className="text-sm text-ink-2">Motivo da recusa: {p.motivoRecusa}</p>}

      {detalhes.length > 0 && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-line pt-3 text-sm">
          {detalhes.map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="t-legenda text-ink-3">{k}</dt>
              <dd className="truncate text-ink-1">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {p.condicoes && <p className="whitespace-pre-line text-sm text-ink-2">{p.condicoes}</p>}

      <p className="t-legenda text-ink-3">
        Registrada {p.criadoPor ? `por ${p.criadoPor.nome.split(" ")[0]} ` : ""}em {dataCurta(p.criadoEm)}
      </p>

      <div className="flex flex-wrap gap-2 border-t border-line pt-3">
        {emJogo && (
          <>
            <Resposta proposta={p} acao="contraproposta" />
            <Resposta proposta={p} acao="aceita" />
            <Resposta proposta={p} acao="recusada" />
            <Resposta proposta={p} acao="cancelada" />
          </>
        )}
        <Button asChild variant="ghost" size="sm">
          <a href={`/propostas/${p.id}/imprimir`} target="_blank" rel="noopener">
            <FileText aria-hidden /> PDF
          </a>
        </Button>
        {podeExcluir && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Excluir proposta"
            className="ml-auto"
            onClick={() =>
              confirm("Excluir esta proposta? Use só para registro feito por engano.") &&
              iniciar(async () => {
                const r = await excluirProposta(p.id)
                if (r.ok) toast("Proposta excluída")
                else toast.error(r.erro)
              })
            }
          >
            <Trash2 aria-hidden />
          </Button>
        )}
      </div>
    </li>
  )
}

const RESPOSTA = {
  contraproposta: { botao: "Contraproposta", titulo: "Contraproposta do proprietário", texto: "O card vai para Negociação." },
  aceita: { botao: "Aceita", titulo: "Proposta aceita", texto: "Negócio fechado: o card vai para Ganho." },
  recusada: { botao: "Recusada", titulo: "Proposta recusada", texto: "O card continua na etapa atual: registre uma nova proposta ou mova o card." },
  cancelada: { botao: "Cancelar", titulo: "Cliente desistiu da proposta", texto: "A proposta sai de jogo; o card continua na etapa atual." },
} as const

function Resposta({ proposta, acao }: { proposta: PropostaItem; acao: keyof typeof RESPOSTA }) {
  const [aberto, setAberto] = useState(false)
  const inicial = acao === "aceita" ? String(proposta.valorContraproposta ?? proposta.valor).replace(".", ",") : ""
  const [valor, setValor] = useState(inicial)
  const [motivo, setMotivo] = useState("")
  const [erro, setErro] = useState<string | null>(null)
  const [pendente, iniciar] = useTransition()
  const c = RESPOSTA[acao]
  const numero = lerNumero(valor)

  const enviar = () =>
    iniciar(async () => {
      setErro(null)
      const r = await responderPropostaAcao(
        proposta.id,
        acao === "contraproposta"
          ? { acao, valor: numero ?? 0 }
          : acao === "aceita"
            ? { acao, valor: numero }
            : acao === "recusada"
              ? { acao, motivo: motivo || undefined }
              : { acao },
      )
      if (!r.ok) return setErro(r.erro)
      setAberto(false)
      toast.success(c.titulo)
    })

  return (
    <Dialog open={aberto} onOpenChange={(a) => (setAberto(a), setErro(null))}>
      <DialogTrigger asChild>
        <Button variant={acao === "aceita" ? "secondary" : "ghost"} size="sm">
          {c.botao}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{c.titulo}</DialogTitle>
          <DialogDescription>{c.texto}</DialogDescription>
        </DialogHeader>
        {(acao === "contraproposta" || acao === "aceita") && (
          <div className="flex flex-col gap-2">
            <Label htmlFor={`valor-${proposta.id}-${acao}`}>{acao === "aceita" ? "Valor fechado (R$)" : "Valor da contraproposta (R$)"}</Label>
            <Input id={`valor-${proposta.id}-${acao}`} inputMode="decimal" autoComplete="off" value={valor} onChange={(e) => setValor(e.target.value)} className="t-valor" />
            <Previa valor={numero} anunciado={proposta.valorAnunciado} />
          </div>
        )}
        {acao === "recusada" && (
          <div className="flex flex-col gap-2">
            <Label htmlFor={`motivo-${proposta.id}`}>Motivo (opcional)</Label>
            <Textarea id={`motivo-${proposta.id}`} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Proprietário não aceita abaixo de R$ 2,7 mi." className="min-h-20" />
          </div>
        )}
        {erro && (
          <p role="alert" className="text-sm text-sla">
            {erro}
          </p>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={() => setAberto(false)}>
            Voltar
          </Button>
          <Button variant="primary" onClick={enviar} disabled={pendente}>
            {pendente ? "Salvando…" : "Confirmar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function NovaProposta({ oportunidadeId, valorAnunciado, substitui }: { oportunidadeId: string; valorAnunciado: number | null; substitui: boolean }) {
  const [aberto, setAberto] = useState(false)
  const [valor, setValor] = useState("")
  const [forma, setForma] = useState<FormaPagamento | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [pendente, iniciar] = useTransition()
  const numero = lerNumero(valor)
  const comPermuta = forma === "permuta_mais_saldo"

  const enviar = (f: FormData) =>
    iniciar(async () => {
      setErro(null)
      const r = await criarProposta({
        oportunidadeId,
        valor: numero ?? 0,
        formaPagamento: forma,
        entrada: lerNumero(f.get("entrada")) ?? null,
        valorPermuta: comPermuta ? (lerNumero(f.get("valorPermuta")) ?? null) : null,
        permutaDescricao: comPermuta ? String(f.get("permutaDescricao") ?? "") || null : null,
        condicoes: String(f.get("condicoes") ?? "") || null,
        validaAte: String(f.get("validaAte") ?? "") || null,
      })
      if (!r.ok) return setErro(r.erro)
      setAberto(false)
      setValor("")
      setForma(null)
      toast.success("Proposta registrada", { description: "Está na linha do tempo; o PDF fica disponível no cartão da proposta." })
    })

  return (
    <Dialog open={aberto} onOpenChange={(a) => (setAberto(a), setErro(null))}>
      <DialogTrigger asChild>
        <Button variant="secondary" className="self-start">
          <Plus aria-hidden /> {substitui ? "Nova proposta do cliente" : "Registrar proposta"}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Proposta do cliente</DialogTitle>
          <DialogDescription>
            {substitui ? "A proposta em aberto vira “substituída” e esta passa a valer." : "O card vai para a etapa Proposta e o corretor recebe a tarefa de cobrar o retorno."}
          </DialogDescription>
        </DialogHeader>
        <form action={enviar} className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <Label htmlFor="proposta-valor">Valor oferecido (R$)</Label>
            <Input id="proposta-valor" required inputMode="decimal" autoComplete="off" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="2.650.000" className="t-valor" />
            <Previa valor={numero} anunciado={valorAnunciado} />
          </div>
          <fieldset>
            <legend className="t-secao mb-2 text-ink-3">Forma de pagamento</legend>
            <div className="flex flex-wrap gap-1.5">
              {(Object.entries(FORMAS_PAGAMENTO) as [FormaPagamento, string][]).map(([k, v]) => (
                <button key={k} type="button" aria-pressed={forma === k} onClick={() => setForma(forma === k ? null : k)} className={pill}>
                  {v}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="proposta-entrada">Entrada (R$, opcional)</Label>
              <Input id="proposta-entrada" name="entrada" inputMode="decimal" autoComplete="off" placeholder="800.000" className="t-valor" />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="proposta-validade">Válida até (opcional)</Label>
              <Input id="proposta-validade" name="validaAte" type="date" />
            </div>
          </div>
          {comPermuta && (
            <div className="grid gap-5 sm:grid-cols-[180px_minmax(0,1fr)]">
              <div className="flex flex-col gap-2">
                <Label htmlFor="proposta-permuta">Permuta (R$)</Label>
                <Input id="proposta-permuta" name="valorPermuta" inputMode="decimal" autoComplete="off" placeholder="1.200.000" className="t-valor" />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="proposta-permuta-desc">O que entra na permuta</Label>
                <Input id="proposta-permuta-desc" name="permutaDescricao" placeholder="Apartamento no Duque de Caxias, 3 suítes" />
              </div>
            </div>
          )}
          <div className="flex flex-col gap-2">
            <Label htmlFor="proposta-condicoes">Condições (opcional)</Label>
            <Textarea id="proposta-condicoes" name="condicoes" placeholder="Saldo em 3 parcelas semestrais. Chaves na assinatura da escritura." className="min-h-20" />
          </div>
          {erro && (
            <p role="alert" className="border-l-2 border-sla bg-sla-soft px-3 py-2 text-sm text-sla">
              {erro}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setAberto(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={pendente}>
              {pendente ? "Registrando…" : "Registrar proposta"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
