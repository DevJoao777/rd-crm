"use client"

import { Lock, X } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { toast } from "sonner"
import { lerNumero as n, numeroCampo as br } from "@/lib/format"
import { salvarImovel } from "@/server/actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

type Inicial = {
  id?: string
  codigo?: string
  titulo?: string
  tipo?: string
  condominio?: string | null
  bairro?: string
  valorAnunciado?: number
  areaConstruida?: number | null
  areaTerreno?: number | null
  quartos?: number | null
  suites?: number | null
  vagas?: number | null
  caracteristicas?: string[]
  descricao?: string | null
  tourVirtualUrl?: string | null
  videoUrl?: string | null
  status?: "ativo" | "reservado" | "vendido"
  proprietarioNome?: string | null
  proprietarioTelefone?: string | null
  comissaoPercentual?: number | null
}


/** Aceita o link colado sem o https:// do começo. */
const link = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim()
  return s ? (/^https?:\/\//i.test(s) ? s : `https://${s}`) : undefined
}

export function FormImovel({ inicial, podePrivado }: { inicial?: Inicial; podePrivado: boolean }) {
  const router = useRouter()
  const [caracteristicas, setCaracteristicas] = useState(inicial?.caracteristicas ?? [])
  const [nova, setNova] = useState("")
  const [status, setStatus] = useState(inicial?.status ?? "ativo")
  const [erro, setErro] = useState<string | null>(null)
  const [pendente, iniciar] = useTransition()

  const addCaracteristica = () => {
    const c = nova.trim()
    if (c && !caracteristicas.includes(c)) setCaracteristicas([...caracteristicas, c])
    setNova("")
  }

  const enviar = (f: FormData) =>
    iniciar(async () => {
      setErro(null)
      const r = await salvarImovel({
        id: inicial?.id,
        codigo: String(f.get("codigo") ?? ""),
        titulo: String(f.get("titulo") ?? ""),
        tipo: String(f.get("tipo") ?? "Casa"),
        condominio: String(f.get("condominio") ?? "") || undefined,
        bairro: String(f.get("bairro") ?? ""),
        valorAnunciado: n(f.get("valor")) ?? 0,
        areaConstruida: n(f.get("areaConstruida")),
        areaTerreno: n(f.get("areaTerreno")),
        quartos: n(f.get("quartos")),
        suites: n(f.get("suites")),
        vagas: n(f.get("vagas")),
        caracteristicas,
        descricao: String(f.get("descricao") ?? "") || undefined,
        tourVirtualUrl: link(f.get("tourVirtualUrl")),
        videoUrl: link(f.get("videoUrl")),
        status,
        ...(podePrivado
          ? {
              proprietarioNome: String(f.get("proprietarioNome") ?? "") || undefined,
              proprietarioTelefone: String(f.get("proprietarioTelefone") ?? "") || undefined,
              comissaoPercentual: n(f.get("comissao")),
            }
          : {}),
      })
      if (!r.ok) return setErro(r.erro)
      toast.success(inicial?.id ? "Imóvel atualizado" : "Imóvel cadastrado", { description: inicial?.id ? undefined : "Agora adicione as fotos e as plantas." })
      router.push(`/imoveis/${r.data!.id}`)
    })

  const campo = (id: string, rotulo: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{rotulo}</Label>
      <Input id={id} name={id} {...props} />
    </div>
  )

  return (
    <form action={enviar} className="mt-8 flex flex-col gap-10">
      <fieldset className="flex flex-col gap-5">
        <legend className="t-secao mb-4 w-full border-b border-line pb-2 text-ink-3">Identificação</legend>
        <div className="grid gap-5 sm:grid-cols-[160px_1fr]">
          {campo("codigo", "Código", { required: true, defaultValue: inicial?.codigo, placeholder: "SUP-ITA-14", className: "uppercase" })}
          {campo("titulo", "Título", { required: true, defaultValue: inicial?.titulo, placeholder: "Casa Supremo Itália" })}
        </div>
        <div className="grid gap-5 sm:grid-cols-3">
          {campo("tipo", "Tipo", { defaultValue: inicial?.tipo ?? "Casa" })}
          {campo("condominio", "Condomínio", { defaultValue: inicial?.condominio ?? "", placeholder: "Supremo Itália" })}
          {campo("bairro", "Bairro", { required: true, defaultValue: inicial?.bairro, placeholder: "Jardim Itália" })}
        </div>
        <fieldset>
          <legend className="t-secao mb-2 text-ink-3">Status</legend>
          <div className="flex gap-1.5">
            {(["ativo", "reservado", "vendido"] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={status === s}
                onClick={() => setStatus(s)}
                className="h-10 rounded-xs border border-line px-4 text-sm capitalize text-ink-2 aria-pressed:border-champanhe aria-pressed:bg-champanhe-soft aria-pressed:text-ink-1 md:h-9"
              >
                {s}
              </button>
            ))}
          </div>
        </fieldset>
      </fieldset>

      <fieldset className="flex flex-col gap-5">
        <legend className="t-secao mb-4 w-full border-b border-line pb-2 text-ink-3">Valor e características</legend>
        {campo("valor", "Valor anunciado (R$)", { required: true, inputMode: "numeric", defaultValue: br(inicial?.valorAnunciado), placeholder: "2800000", className: "t-valor" })}
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-5">
          {campo("areaConstruida", "Área (m²)", { inputMode: "decimal", defaultValue: br(inicial?.areaConstruida) })}
          {campo("areaTerreno", "Terreno (m²)", { inputMode: "decimal", defaultValue: br(inicial?.areaTerreno) })}
          {campo("quartos", "Quartos", { inputMode: "numeric", defaultValue: inicial?.quartos ?? "" })}
          {campo("suites", "Suítes", { inputMode: "numeric", defaultValue: inicial?.suites ?? "" })}
          {campo("vagas", "Vagas", { inputMode: "numeric", defaultValue: inicial?.vagas ?? "" })}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="nova-caracteristica">Diferenciais</Label>
          <div className="flex gap-2">
            <Input
              id="nova-caracteristica"
              value={nova}
              onChange={(e) => setNova(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addCaracteristica())}
              placeholder="Piscina aquecida"
            />
            <Button type="button" variant="secondary" onClick={addCaracteristica}>
              Adicionar
            </Button>
          </div>
          {caracteristicas.length > 0 && (
            <ul className="flex flex-wrap gap-1.5">
              {caracteristicas.map((c) => (
                <li key={c} className="flex items-center gap-1 rounded-xs border border-line py-1 pr-1 pl-2.5 text-sm text-ink-2">
                  {c}
                  <button type="button" onClick={() => setCaracteristicas(caracteristicas.filter((x) => x !== c))} className="flex size-7 items-center justify-center rounded-xs hover:bg-surface-1" aria-label={`Remover ${c}`}>
                    <X className="size-3.5" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="descricao">Descrição</Label>
          <Textarea id="descricao" name="descricao" defaultValue={inicial?.descricao ?? ""} placeholder="Casa térrea com projeto contemporâneo…" />
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-5">
        <legend className="t-secao mb-4 w-full border-b border-line pb-2 text-ink-3">Tour e vídeo</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          {campo("tourVirtualUrl", "Tour virtual (link)", {
            inputMode: "url",
            autoComplete: "off",
            spellCheck: false,
            defaultValue: inicial?.tourVirtualUrl ?? "",
            placeholder: "https://my.matterport.com/show/?m=…",
          })}
          {campo("videoUrl", "Vídeo (link)", { inputMode: "url", autoComplete: "off", spellCheck: false, defaultValue: inicial?.videoUrl ?? "", placeholder: "https://youtu.be/…" })}
        </div>
        <p className="t-legenda text-ink-3">
          Os links aparecem no card do lead e entram nas mensagens como {"{link_tour}"} e {"{link_video}"}. Plantas e PDFs são anexados na página do imóvel.
        </p>
      </fieldset>

      {podePrivado && (
        <fieldset className="flex flex-col gap-5">
          <legend className="t-secao mb-4 flex w-full items-center gap-2 border-b border-line pb-2 text-ink-3">
            <Lock className="size-3.5" aria-hidden /> Proprietário e comissão · só sócios
          </legend>
          <div className="grid gap-5 sm:grid-cols-[1fr_1fr_140px]">
            {campo("proprietarioNome", "Proprietário", { defaultValue: inicial?.proprietarioNome ?? "" })}
            {campo("proprietarioTelefone", "Telefone", { inputMode: "tel", defaultValue: inicial?.proprietarioTelefone ?? "" })}
            {campo("comissao", "Comissão (%)", { inputMode: "decimal", defaultValue: br(inicial?.comissaoPercentual) })}
          </div>
        </fieldset>
      )}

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
          {pendente ? "Salvando…" : inicial?.id ? "Salvar alterações" : "Cadastrar imóvel"}
        </Button>
      </div>
    </form>
  )
}
