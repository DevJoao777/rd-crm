"use client"

import { cn } from "cn"
import { Download, FileSpreadsheet, Upload } from "lucide-react"
import Link from "next/link"
import { useRef, useState, useTransition } from "react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { Origem } from "@/db/schema"
import { escreverCsv } from "@/lib/csv"
import { CAMPOS_IMPORTACAO, ORIGENS, type CampoImportacao } from "@/lib/domain"
import { analisarPlanilha, importarLeads, type Analise, type Relatorio } from "@/server/acoes/importacao"

const selectBase =
  "h-11 w-full border-0 border-b border-pedra/60 bg-transparent px-0 text-base text-ink-1 outline-none focus-visible:border-champanhe md:h-10 md:text-sm [&>option]:bg-surface-3"

const pill =
  "min-h-10 border border-line px-3 text-[0.8125rem] text-ink-2 transition-colors hover:border-line-strong aria-pressed:border-champanhe aria-pressed:bg-champanhe-soft aria-pressed:text-ink-1 md:min-h-9"

const STATUS: Record<Relatorio["linhas"][number]["status"], [Parameters<typeof Badge>[0]["variant"], string]> = {
  novo: ["ganho", "Novo"],
  conversao: ["marca", "Já existe"],
  ignorado: ["neutro", "Ignorado"],
  invalido: ["sla", "Inválido"],
}

export function Importador({ podeAtribuirAMim }: { podeAtribuirAMim: boolean }) {
  const [analise, setAnalise] = useState<(Analise & { arquivo: string }) | null>(null)
  const [mapa, setMapa] = useState<Partial<Record<CampoImportacao, string>>>({})
  const [origemPadrao, setOrigemPadrao] = useState<Origem>("outro")
  const [etapa, setEtapa] = useState<"novo" | "primeiro_contato" | "nutricao">("primeiro_contato")
  const [duplicados, setDuplicados] = useState<"ignorar" | "nova_conversao">("ignorar")
  const [atribuirAMim, setAtribuirAMim] = useState(false)
  const [consentimento, setConsentimento] = useState(false)
  // A simulação vale para a configuração em que foi feita: mudou coluna ou opção, simula de novo.
  const [simulada, setSimulada] = useState<{ rel: Relatorio; config: string } | null>(null)
  const config = JSON.stringify([mapa, origemPadrao, etapa, duplicados, atribuirAMim])
  const simulacao = simulada?.config === config ? simulada.rel : null
  const [final, setFinal] = useState<Relatorio | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [pendente, iniciar] = useTransition()
  const input = useRef<HTMLInputElement>(null)

  const escolher = (f: File | undefined) => {
    if (!f) return
    const form = new FormData()
    form.append("arquivo", f)
    setErro(null)
    setSimulada(null)
    setFinal(null)
    iniciar(async () => {
      const r = await analisarPlanilha(form)
      if (!r.ok) return setErro(r.erro)
      setAnalise({ ...r.data!, arquivo: f.name })
      setMapa(r.data!.mapa)
    })
  }

  const enviar = (simular: boolean) => {
    if (!analise) return
    if (!mapa.nome || !mapa.telefone) return setErro("Indique as colunas de nome e telefone.")
    // Simular é só olhar: o aceite LGPD é exigido na hora de gravar.
    if (!simular && !consentimento) return setErro("Para importar, confirme que os contatos autorizaram o contato da RD (LGPD).")
    setErro(null)
    const configEnviada = config
    iniciar(async () => {
      const r = await importarLeads({
        linhas: analise.linhas,
        mapa: { ...mapa, nome: mapa.nome!, telefone: mapa.telefone! },
        opcoes: { origemPadrao, etapa, duplicados, atribuirAMim, consentimento },
        simular,
      })
      if (!r.ok) return setErro(r.erro)
      if (simular) setSimulada({ rel: r.data!, config: configEnviada })
      else {
        setFinal(r.data!)
        toast.success(`${r.data!.novos} leads importados`)
      }
    })
  }

  const baixarRelatorio = (rel: Relatorio) => {
    const csv = escreverCsv(
      ["Linha", "Nome", "Telefone", "Situação", "Motivo", "Imóvel"],
      rel.linhas.map((l) => [l.linha, l.nome, l.telefone, STATUS[l.status][1], l.motivo ?? "", l.imovel ?? "A definir"]),
    )
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
    const a = Object.assign(document.createElement("a"), { href: url, download: "relatorio-importacao.csv" })
    a.click()
    URL.revokeObjectURL(url)
  }

  if (final)
    return (
      <div className="mt-8 flex flex-col gap-6">
        <Resumo r={final} final />
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="primary">
            <Link href="/funil">Ver no funil</Link>
          </Button>
          <Button variant="secondary" onClick={() => baixarRelatorio(final)}>
            <Download aria-hidden /> Relatório da importação
          </Button>
          <Button variant="ghost" onClick={() => (setAnalise(null), setFinal(null), setSimulada(null))}>
            Importar outra planilha
          </Button>
        </div>
      </div>
    )

  return (
    <div className="mt-8 flex flex-col gap-10">
      {/* 1. Arquivo */}
      <section className="flex flex-col gap-4">
        <h2 className="border-b border-line pb-2 t-rotulo text-champanhe-ink">01 — Planilha</h2>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={() => input.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => (e.preventDefault(), escolher(e.dataTransfer.files[0]))}
            disabled={pendente}
            className={cn(
              "flex min-h-20 flex-1 items-center justify-center gap-3 border border-dashed border-line-strong px-4 t-secao text-ink-3 transition-colors hover:border-champanhe hover:text-ink-1",
              pendente && !analise && "animate-pulse",
            )}
          >
            {analise ? <FileSpreadsheet className="size-5 text-champanhe" aria-hidden /> : <Upload className="size-5" aria-hidden />}
            {analise ? (
              <span className="normal-case tracking-normal text-ink-1">
                {analise.arquivo} · {analise.linhas.length} linhas{analise.truncada ? " (limite de 5.000)" : ""}
              </span>
            ) : (
              "Escolher .xlsx ou .csv"
            )}
          </button>
          <Button asChild variant="ghost">
            <a href="/api/exportar/modelo-importacao">
              <Download aria-hidden /> Baixar modelo
            </a>
          </Button>
        </div>
        <input ref={input} type="file" accept=".xlsx,.csv,.txt" hidden onChange={(e) => (escolher(e.target.files?.[0]), (e.target.value = ""))} />
      </section>

      {analise && (
        <>
          {/* 2. Colunas */}
          <section className="flex flex-col gap-4">
            <h2 className="border-b border-line pb-2 t-rotulo text-champanhe-ink">02 — Colunas</h2>
            <p className="t-legenda text-ink-3">Reconhecemos as colunas pelo nome. Confira e ajuste o que for preciso.</p>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-4 sm:grid-cols-2">
              {(Object.entries(CAMPOS_IMPORTACAO) as [CampoImportacao, string][]).map(([campo, rotulo]) => (
                <label key={campo} className="flex flex-col gap-1.5">
                  <span className="t-secao text-ink-3">
                    {rotulo}
                    {(campo === "nome" || campo === "telefone") && " *"}
                  </span>
                  <select value={mapa[campo] ?? ""} onChange={(e) => setMapa({ ...mapa, [campo]: e.target.value || undefined })} className={selectBase}>
                    <option value="">— não usar —</option>
                    {analise.colunas.map((c) => (
                      <option key={c} value={c}>
                        {c}
                        {analise.linhas[0]?.[c] ? `  (ex.: ${analise.linhas[0][c].slice(0, 28)})` : ""}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </section>

          {/* 3. Regras */}
          <section className="flex flex-col gap-5">
            <h2 className="border-b border-line pb-2 t-rotulo text-champanhe-ink">03 — Como entram</h2>
            <fieldset>
              <legend className="t-secao mb-2 text-ink-3">Etapa de entrada</legend>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ["primeiro_contato", "Primeiro contato (já foram contatados)"],
                    ["nutricao", "Em nutrição"],
                    ["novo", "Novo lead (com SLA)"],
                  ] as const
                ).map(([k, v]) => (
                  <button key={k} type="button" aria-pressed={etapa === k} onClick={() => setEtapa(k)} className={pill}>
                    {v}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="t-secao mb-2 text-ink-3">Telefone que já está no CRM</legend>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" aria-pressed={duplicados === "ignorar"} onClick={() => setDuplicados("ignorar")} className={pill}>
                  Ignorar a linha
                </button>
                <button type="button" aria-pressed={duplicados === "nova_conversao"} onClick={() => setDuplicados("nova_conversao")} className={pill}>
                  Registrar como nova conversão
                </button>
              </div>
            </fieldset>
            <label className="flex max-w-sm flex-col gap-1.5">
              <span className="t-secao text-ink-3">Origem quando a planilha não informa</span>
              <select value={origemPadrao} onChange={(e) => setOrigemPadrao(e.target.value as Origem)} className={selectBase}>
                {(Object.entries(ORIGENS) as [Origem, string][]).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            {podeAtribuirAMim && (
              <label className="flex cursor-pointer items-center gap-3 text-sm text-ink-2">
                <input type="checkbox" checked={atribuirAMim} onChange={(e) => setAtribuirAMim(e.target.checked)} className="size-5 accent-[var(--accent)]" />
                Atribuir os leads importados a mim
              </label>
            )}
            <label className="flex cursor-pointer items-start gap-3 border border-line p-3 transition-colors hover:border-line-strong">
              <input type="checkbox" checked={consentimento} onChange={(e) => setConsentimento(e.target.checked)} className="mt-0.5 size-5 accent-[var(--accent)]" />
              <span className="text-sm text-ink-2">
                Os contatos desta planilha autorizaram o contato da RD (LGPD).
                <span className="block t-legenda text-ink-3">Registramos a declaração, a data e quem importou em cada lead.</span>
              </span>
            </label>
          </section>

          {erro && (
            <p role="alert" className="border-l-2 border-sla px-3 py-2 text-sm text-sla">
              {erro}
            </p>
          )}

          <div className="flex flex-wrap gap-2 border-t border-line pt-6">
            <Button variant="secondary" onClick={() => enviar(true)} disabled={pendente}>
              {pendente && !simulacao ? "Simulando…" : "Simular"}
            </Button>
            <Button variant="primary" onClick={() => enviar(false)} disabled={pendente || !simulacao}>
              {pendente && simulacao ? "Importando…" : simulacao ? `Importar ${simulacao.novos + simulacao.conversoes} leads` : "Importar"}
            </Button>
          </div>

          {simulacao && <Resumo r={simulacao} />}
        </>
      )}

      {!analise && erro && (
        <p role="alert" className="border-l-2 border-sla px-3 py-2 text-sm text-sla">
          {erro}
        </p>
      )}
    </div>
  )
}

function Resumo({ r, final }: { r: Relatorio; final?: boolean }) {
  const problemas = r.linhas.filter((l) => l.status !== "novo")
  const entram = r.novos + r.conversoes
  const comImovel = r.linhas.filter((l) => (l.status === "novo" || l.status === "conversao") && l.imovel).length
  return (
    <section className="flex flex-col gap-4">
      <h2 className="border-b border-line pb-2 t-rotulo text-champanhe-ink">{final ? "Importação concluída" : "Simulação — nada foi gravado ainda"}</h2>
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {(
          [
            ["Novos", r.novos],
            ["Já no CRM", r.conversoes],
            ["Ignorados", r.ignorados],
            ["Inválidos", r.invalidos],
          ] as const
        ).map(([rot, n]) => (
          <div key={rot} className="border-l border-line pl-3">
            <dt className="t-secao text-ink-3">{rot}</dt>
            <dd className="t-kpi text-4xl">{n}</dd>
          </div>
        ))}
      </dl>
      {entram > 0 && (
        <p className="t-legenda text-ink-3">
          Imóvel reconhecido em {comImovel} de {entram}
          {comImovel < entram ? "; os demais entram como imóvel a definir." : "."}
        </p>
      )}
      {problemas.length > 0 && (
        // Lista em vez de tabela: no celular cada linha vira um bloco, sem rolagem lateral.
        <ul className="max-h-96 overflow-auto border border-line text-sm">
          <li aria-hidden className="hidden grid-cols-[56px_minmax(0,1.2fr)_150px_minmax(0,2fr)] gap-3 border-b border-line px-3 py-2 t-secao text-champanhe-ink sm:grid">
            <span>Linha</span>
            <span>Nome</span>
            <span>Telefone</span>
            <span>Situação</span>
          </li>
          {problemas.slice(0, 200).map((l) => (
            <li
              key={l.linha}
              className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 border-b border-line px-3 py-2.5 last:border-b-0 sm:grid-cols-[56px_minmax(0,1.2fr)_150px_minmax(0,2fr)] sm:items-baseline"
            >
              <span className="t-valor text-ink-3">{l.linha}</span>
              <span className="truncate text-ink-1">
                {l.nome || "—"}
                <span className="t-valor text-ink-3 sm:hidden"> · {l.telefone || "—"}</span>
              </span>
              <span className="hidden t-valor text-ink-2 sm:block">{l.telefone || "—"}</span>
              <span className="col-start-2 sm:col-start-auto">
                <Badge variant={STATUS[l.status][0]}>{STATUS[l.status][1]}</Badge>
                {l.motivo && <span className="ml-2 t-legenda text-ink-3">{l.motivo}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
