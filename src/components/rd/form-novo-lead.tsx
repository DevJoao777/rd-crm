"use client"

import { cn } from "cn"
import { Check, HelpCircle } from "lucide-react"
import { useRouter } from "next/navigation"
import { useMemo, useState, useTransition } from "react"
import { toast } from "sonner"
import type { Origem } from "@/db/schema"
import { ORIGENS } from "@/lib/domain"
import { detectarImovelNoTexto } from "@/lib/identificacao"
import { criarLead } from "@/server/actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { FotoImovel, Valor } from "./primitivos"

type ImovelOpcao = { id: string; codigo: string; titulo: string; condominio: string | null; status: string; valor: number; capa: string | null }

/** Escolha explícita de quem cadastra: o card entra como "imóvel a definir". */
const NAO_SEI = "nao_sei"

const cartao =
  "group relative overflow-hidden rounded-lg border border-line bg-surface-2 text-left transition-[border-color,box-shadow] hover:border-line-strong aria-checked:border-champanhe aria-checked:shadow-[0_0_0_1px_var(--accent)]"

/** (65) 99999-0000 enquanto digita */
function mascaraTelefone(v: string) {
  const d = v.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "").slice(0, 11)
  if (d.length <= 2) return d.length ? `(${d}` : ""
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}

function Marca({ ativo }: { ativo: boolean }) {
  return (
    <span className={cn("absolute top-2 right-2 flex size-6 items-center justify-center bg-champanhe text-grafite transition-opacity", ativo ? "opacity-100" : "opacity-0")}>
      <Check className="size-3.5" strokeWidth={2.5} aria-hidden />
    </span>
  )
}

export function FormNovoLead({ imoveis }: { imoveis: ImovelOpcao[] }) {
  const router = useRouter()
  // Escolha feita à mão. Enquanto ninguém escolher, vale o imóvel reconhecido na mensagem.
  const [escolha, setEscolha] = useState<string | null>(imoveis.length === 1 ? imoveis[0]!.id : null)
  const [mensagem, setMensagem] = useState("")
  const [origem, setOrigem] = useState<Origem>("whatsapp")
  const [telefone, setTelefone] = useState("")
  const [consentimento, setConsentimento] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [pendente, iniciar] = useTransition()

  const reconhecido = useMemo(() => detectarImovelNoTexto([mensagem], imoveis), [mensagem, imoveis])
  const selecionado = escolha ?? reconhecido?.imovel.id ?? null

  const enviar = (form: FormData) => {
    setErro(null)
    if (!selecionado) return setErro("Escolha o imóvel de interesse ou marque “Ainda não sei”.")
    const imovelId = selecionado === NAO_SEI ? null : selecionado
    iniciar(async () => {
      const r = await criarLead({
        nome: String(form.get("nome") ?? ""),
        telefone,
        email: String(form.get("email") ?? ""),
        imovelId,
        imovelIdentificadoPor: imovelId && imovelId === reconhecido?.imovel.id ? reconhecido.por : undefined,
        origem,
        detalheOrigem: String(form.get("detalhe") ?? "") || undefined,
        mensagem: mensagem.trim() || undefined,
        observacao: String(form.get("observacao") ?? "") || undefined,
        consentimento,
      })
      if (!r.ok) return setErro(r.erro)
      const { oportunidadeId, duplicado, reativado } = r.data!
      if (reativado) toast("Esse telefone já estava no CRM", { description: "O lead estava parado e voltou para Novo lead, com o SLA correndo de novo." })
      else if (duplicado) toast("Esse telefone já estava no CRM", { description: "Registramos uma nova conversão no histórico do lead." })
      else
        toast.success("Lead cadastrado", {
          description: imovelId ? "Ele entrou em Novo lead. O cronômetro de SLA já está correndo." : "Ele entrou em Novo lead com o imóvel a definir. O SLA já está correndo.",
        })
      router.push(`/oportunidades/${oportunidadeId}`)
    })
  }

  return (
    <form action={enviar} className="mt-8 flex flex-col gap-10">
      <fieldset className="flex flex-col gap-5">
        <legend className="t-secao mb-4 w-full border-b border-line pb-2 text-ink-3">Contato</legend>
        <div className="flex flex-col gap-2">
          <Label htmlFor="nome">Nome</Label>
          <Input id="nome" name="nome" required autoComplete="off" placeholder="Marcelo Andrade" />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="telefone">Telefone (WhatsApp)</Label>
            <Input
              id="telefone"
              name="telefone"
              required
              inputMode="tel"
              autoComplete="off"
              value={telefone}
              onChange={(e) => setTelefone(mascaraTelefone(e.target.value))}
              placeholder="(65) 99999-0000"
              className="t-valor"
            />
            <p className="t-legenda text-ink-3">Se o número já existir, não duplicamos: registramos a nova conversão.</p>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="email">E-mail (opcional)</Label>
            <Input id="email" name="email" type="email" autoComplete="off" placeholder="marcelo@empresa.com.br" />
          </div>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-5">
        <legend className="t-secao mb-4 w-full border-b border-line pb-2 text-ink-3">Imóvel de interesse</legend>
        <div className="flex flex-col gap-2">
          <Label htmlFor="mensagem">Mensagem do cliente (opcional)</Label>
          <Textarea
            id="mensagem"
            value={mensagem}
            onChange={(e) => setMensagem(e.target.value)}
            maxLength={4000}
            placeholder="Cole aqui o que o cliente escreveu no WhatsApp."
            className="min-h-20"
          />
          <p aria-live="polite" className="t-legenda text-ink-3">
            {!reconhecido ? (
              "Se ela citar o código, o nome do imóvel ou o condomínio, o CRM reconhece sozinho."
            ) : selecionado === reconhecido.imovel.id ? (
              <>
                <Check className="mr-1 inline size-3.5 align-[-2px] text-champanhe-ink" strokeWidth={2.5} aria-hidden />
                Reconhecido pelo {reconhecido.por === "codigo" ? "código" : "nome"} <span className="text-ink-1">“{reconhecido.trecho}”</span>.
              </>
            ) : (
              <>
                A mensagem cita <span className="text-ink-1">“{reconhecido.trecho}”</span>.{" "}
                <button type="button" onClick={() => setEscolha(reconhecido.imovel.id)} className="text-ink-1 underline decoration-champanhe underline-offset-4">
                  Usar {reconhecido.imovel.titulo}
                </button>
              </>
            )}
          </p>
        </div>
        <div role="radiogroup" aria-label="Imóvel de interesse" className="grid gap-3 sm:grid-cols-3">
          {imoveis.map((im) => (
            <button
              key={im.id}
              type="button"
              role="radio"
              aria-checked={selecionado === im.id}
              aria-label={`${im.titulo}${im.condominio ? `, ${im.condominio}` : ""}`}
              onClick={() => setEscolha(im.id)}
              className={cartao}
            >
              <FotoImovel src={im.capa} alt="" className="aspect-[16/10] w-full" />
              <Marca ativo={selecionado === im.id} />
              <span className="block p-3">
                <span className="block truncate text-sm font-semibold text-ink-1">{im.titulo}</span>
                <span className="flex items-center justify-between gap-2 t-legenda text-ink-3">
                  <span className="truncate">{im.condominio}</span>
                  <Valor v={im.valor} curto className="text-ink-2" />
                </span>
              </span>
            </button>
          ))}
          <button
            type="button"
            role="radio"
            aria-checked={selecionado === NAO_SEI}
            aria-label="Ainda não sei: entra como imóvel a definir"
            onClick={() => setEscolha(NAO_SEI)}
            className={cn(cartao, "border-dashed")}
          >
            <span className="flex aspect-[16/10] w-full items-center justify-center bg-surface-1 text-ink-3">
              <HelpCircle className="size-7" strokeWidth={1.25} aria-hidden />
            </span>
            <Marca ativo={selecionado === NAO_SEI} />
            <span className="block p-3">
              <span className="block truncate text-sm font-semibold text-ink-1">Ainda não sei</span>
              <span className="block truncate t-legenda text-ink-3">Entra como imóvel a definir</span>
            </span>
          </button>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-5">
        <legend className="t-secao mb-4 w-full border-b border-line pb-2 text-ink-3">Origem</legend>
        <div role="radiogroup" aria-label="Origem do lead" className="flex flex-wrap gap-1.5">
          {(Object.entries(ORIGENS) as [Origem, string][]).map(([k, v]) => (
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
        <div className="flex flex-col gap-2">
          <Label htmlFor="detalhe">{origem === "indicacao" ? "Indicado por" : origem === "parceiro" ? "Corretor parceiro" : "Campanha ou detalhe"}</Label>
          <Input id="detalhe" name="detalhe" placeholder={origem === "indicacao" ? "Dr. Paulo, cliente da Casa Belvedere" : "Supremo Itália · Lançamento set/26"} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="observacao">Observação</Label>
          <Textarea id="observacao" name="observacao" placeholder="Prefere contato depois das 18h. Já conhece o condomínio." className="min-h-20" />
        </div>
      </fieldset>

      <label className="flex cursor-pointer items-start gap-3 rounded-sm border border-line p-3 transition-colors hover:border-line-strong">
        <input type="checkbox" checked={consentimento} onChange={(e) => setConsentimento(e.target.checked)} className="mt-0.5 size-5 accent-[var(--accent)]" />
        <span className="text-sm text-ink-2">
          O lead autorizou o contato da RD (LGPD).
          <span className="block t-legenda text-ink-3">Registramos data, hora e quem cadastrou.</span>
        </span>
      </label>

      {erro && (
        <p role="alert" className="border-l-2 border-sla bg-sla-soft px-3 py-2 text-sm text-sla">
          {erro}
        </p>
      )}

      <div className="flex flex-col-reverse gap-2 border-t border-line pt-6 sm:flex-row sm:justify-end">
        <Button type="button" variant="ghost" onClick={() => router.back()}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" size="lg" disabled={pendente}>
          {pendente ? "Cadastrando…" : "Cadastrar lead"}
        </Button>
      </div>
    </form>
  )
}
