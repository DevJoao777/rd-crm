"use client"

import { Download, Search } from "lucide-react"
import Link from "next/link"
import { useMemo, useState } from "react"
import type { Etapa } from "@/db/schema"
import { ETAPAS, ORIGENS } from "@/lib/domain"
import { dataCurta } from "@/lib/format"
import type { getListaLeads } from "@/server/queries"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Avatar, EtapaTag, FotoImovel, TemperaturaTag, Valor } from "./primitivos"
import { Vazio } from "./vazio"

type Linha = Awaited<ReturnType<typeof getListaLeads>>[number]

/*
 * Lista densa de oportunidades. No desktop vira uma tabela alinhada por colunas;
 * no celular, cada linha é um bloco de duas linhas com a foto à esquerda.
 */
export function ListaLeads({ linhas, podeExportar }: { linhas: Linha[]; podeExportar?: boolean }) {
  const [busca, setBusca] = useState("")
  const [etapa, setEtapa] = useState<Etapa | "todas">("todas")

  const filtradas = useMemo(() => {
    const t = busca.trim().toLowerCase()
    const dig = t.replace(/\D/g, "")
    return linhas.filter(
      (l) =>
        (etapa === "todas" || l.etapa === etapa) &&
        (!t || l.lead.nome.toLowerCase().includes(t) || (l.imovel?.titulo ?? "").toLowerCase().includes(t) || (dig.length >= 4 && l.lead.telefone.includes(dig))),
    )
  }, [linhas, busca, etapa])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
          <Input data-busca value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome, telefone ou imóvel" className="pl-9" aria-label="Buscar leads" />
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]" role="radiogroup" aria-label="Filtrar por etapa">
          {[{ id: "todas" as const, nome: "Todas" }, ...ETAPAS].map((e) => (
            <button
              key={e.id}
              role="radio"
              aria-checked={etapa === e.id}
              onClick={() => setEtapa(e.id)}
              className="h-9 shrink-0 rounded-xs border border-line px-2.5 t-legenda text-ink-3 transition-colors hover:border-line-strong aria-checked:border-champanhe aria-checked:bg-champanhe-soft aria-checked:text-ink-1"
            >
              {e.nome}
            </button>
          ))}
        </div>
        {podeExportar && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="shrink-0 sm:ml-auto">
                <Download aria-hidden /> Exportar
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuLabel className="t-secao text-ink-3">{etapa === "todas" ? "Todas as etapas" : "Etapa filtrada"}</DropdownMenuLabel>
              {(["xlsx", "csv"] as const).map((f) => (
                <DropdownMenuItem key={f} asChild>
                  <a href={`/api/exportar/leads?formato=${f}${etapa === "todas" ? "" : `&etapa=${etapa}`}`}>{f === "xlsx" ? "Excel (.xlsx)" : "CSV para Excel (;)"}</a>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {filtradas.length === 0 ? (
        <Vazio
          ilustracao="busca"
          titulo="Nenhum lead encontrado"
          texto={busca ? `Nada com “${busca}”. Confira a grafia ou busque pelo telefone.` : "Nenhum lead nesta etapa."}
          acao={
            <button onClick={() => (setBusca(""), setEtapa("todas"))} className="t-secao text-champanhe-ink hover:underline">
              Limpar filtros
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-surface-2">
          <div className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_140px_110px_120px_70px] gap-4 border-b border-line px-4 py-2.5 t-secao text-ink-3 lg:grid">
            <span>Lead</span>
            <span>Imóvel</span>
            <span>Etapa</span>
            <span>Temperatura</span>
            <span>Origem</span>
            <span className="text-right">Entrada</span>
          </div>
          <ul>
            {filtradas.map((l) => (
              <li key={l.id} className="border-b border-line last:border-b-0">
                <Link
                  href={`/oportunidades/${l.id}`}
                  className="grid grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-3 py-3 transition-colors hover:bg-surface-1 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_140px_110px_120px_70px] lg:gap-4 lg:px-4"
                >
                  <FotoImovel src={l.imovel?.capa} alt="" className="row-span-2 size-12 lg:hidden" />
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="min-w-0">
                      <span className="block truncate text-[0.9375rem] font-semibold leading-tight text-ink-1">{l.lead.nome}</span>
                      <span className="hidden truncate t-legenda text-ink-3 lg:block">{l.responsavel ? `com ${l.responsavel}` : "Sem responsável"}</span>
                    </span>
                    {l.responsavel && <Avatar nome={l.responsavel} tamanho="sm" className="ml-auto hidden lg:inline-flex" />}
                  </span>
                  <span className="justify-self-end lg:hidden">
                    <EtapaTag etapa={l.etapa} />
                  </span>
                  <span className="col-span-2 flex min-w-0 items-center gap-2 t-legenda text-ink-3 lg:col-span-1 lg:t-corpo">
                    <FotoImovel src={l.imovel?.capa} alt="" className="hidden h-8 w-11 shrink-0 lg:block" />
                    <span className={l.imovel ? "truncate lg:text-ink-2" : "truncate text-atencao"}>{l.imovel?.titulo ?? "Imóvel a definir"}</span>
                    {l.imovel && <Valor v={l.imovel.valor} curto className="shrink-0 text-ink-2" />}
                  </span>
                  <span className="hidden lg:block">
                    <EtapaTag etapa={l.etapa} />
                  </span>
                  <span className="hidden lg:block">
                    <TemperaturaTag t={l.temperatura} compacto />
                  </span>
                  <span className="hidden truncate t-legenda text-ink-3 lg:block">{ORIGENS[l.origem]}</span>
                  <span className="hidden text-right t-legenda t-valor text-ink-3 lg:block">{dataCurta(l.entrouEm)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
