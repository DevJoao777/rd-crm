"use client"

import { cn } from "cn"
import { Download, FileImage, FileSpreadsheet, FileText, Paperclip, Trash2 } from "lucide-react"
import { useRef, useState, useTransition } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { dataCurta } from "@/lib/format"
import { enviarDocumentos, excluirDocumento } from "@/server/acoes/documentos"
import type { DocumentoItem } from "@/server/queries"

const ACEITOS = ".pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,.doc,.docx,.xls,.xlsx"

const icone = (mime: string) => (mime.startsWith("image/") ? FileImage : mime.includes("sheet") || mime.includes("excel") ? FileSpreadsheet : FileText)
const tamanho = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1).replace(".", ",")} MB`)

/*
 * Documentos de um lead ou de um imóvel. Os arquivos ficam em armazenamento privado
 * e abrem por /api/arquivos/[id], que confere quem pode ver.
 */
export function Documentos({
  alvo,
  documentos,
  categorias,
  podeEnviar,
  podeExcluir,
  vazio,
}: {
  alvo: { tipo: "lead"; id: string; oportunidadeId?: string } | { tipo: "imovel"; id: string }
  documentos: DocumentoItem[]
  categorias: Record<string, string>
  podeEnviar: boolean
  podeExcluir: boolean
  vazio: string
}) {
  const [categoria, setCategoria] = useState(Object.keys(categorias)[0]!)
  const [enviando, iniciar] = useTransition()
  const [arrastando, setArrastando] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  const enviar = (lista: FileList | null) => {
    if (!lista?.length) return
    const form = new FormData()
    for (const f of lista) form.append("arquivos", f)
    iniciar(async () => {
      const r = await enviarDocumentos(alvo, categoria, form)
      if (r.ok) toast.success(r.data!.enviados > 1 ? `${r.data!.enviados} documentos anexados` : "Documento anexado")
      else toast.error(r.erro)
    })
  }

  return (
    <div className="flex flex-col gap-3">
      {documentos.length === 0 ? (
        <p className="t-legenda text-ink-3">{vazio}</p>
      ) : (
        <ul className="flex flex-col">
          {documentos.map((d) => {
            const Icone = icone(d.mime)
            return (
              <li key={d.id} className="group flex items-center gap-3 border-b border-line py-2 last:border-b-0">
                <Icone className="size-5 shrink-0 text-ink-3" aria-hidden />
                <a href={`/api/arquivos/${d.id}`} target="_blank" rel="noopener" className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-ink-1 underline-offset-4 group-hover:underline">{d.nome}</span>
                  <span className="block truncate t-legenda text-ink-3">
                    {categorias[d.categoria] ?? d.categoria} · {tamanho(d.tamanho)} · {dataCurta(d.criadoEm)}
                    {d.enviadoPor && ` · ${d.enviadoPor.split(" ")[0]}`}
                  </span>
                </a>
                <Button asChild variant="ghost" size="icon-sm" aria-label={`Baixar ${d.nome}`}>
                  <a href={`/api/arquivos/${d.id}?baixar=1`}>
                    <Download aria-hidden />
                  </a>
                </Button>
                {podeExcluir && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Excluir ${d.nome}`}
                    onClick={() =>
                      iniciar(async () => {
                        const r = await excluirDocumento(d.id)
                        if (r.ok) toast("Documento excluído")
                        else toast.error(r.erro)
                      })
                    }
                  >
                    <Trash2 aria-hidden />
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {podeEnviar && (
        <div className="flex flex-col gap-2">
          <div role="radiogroup" aria-label="Categoria do documento" className="flex flex-wrap gap-1.5">
            {Object.entries(categorias).map(([k, v]) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={categoria === k}
                onClick={() => setCategoria(k)}
                className="min-h-9 border border-line px-2.5 t-legenda text-ink-3 transition-colors hover:border-line-strong aria-checked:border-champanhe aria-checked:text-ink-1 md:min-h-8"
              >
                {v}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={enviando}
            onClick={() => input.current?.click()}
            onDragOver={(e) => (e.preventDefault(), setArrastando(true))}
            onDragLeave={() => setArrastando(false)}
            onDrop={(e) => (e.preventDefault(), setArrastando(false), enviar(e.dataTransfer.files))}
            className={cn(
              "flex min-h-14 items-center justify-center gap-2 border border-dashed border-line-strong px-3 t-secao text-ink-3 transition-colors hover:border-champanhe hover:text-ink-1",
              arrastando && "border-champanhe text-ink-1",
              enviando && "animate-pulse",
            )}
          >
            <Paperclip className="size-4" aria-hidden />
            {enviando ? "Enviando…" : "Anexar arquivo"}
            <span className="hidden normal-case tracking-normal md:inline">· ou arraste para cá (PDF, imagem, Word, Excel · até 25 MB)</span>
          </button>
          <input ref={input} type="file" multiple accept={ACEITOS} hidden onChange={(e) => (enviar(e.target.files), (e.target.value = ""))} />
        </div>
      )}
    </div>
  )
}
