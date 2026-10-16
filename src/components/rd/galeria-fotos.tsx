"use client"

import { cn } from "cn"
import { ChevronLeft, ChevronRight, ImagePlus, Star, Trash2 } from "lucide-react"
import { useRef, useState, useTransition } from "react"
import { toast } from "sonner"
import { definirCapa, enviarFotos, removerFoto } from "@/server/actions"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"

type Foto = { id: string; url: string; capa: boolean }

export function GaleriaFotos({ imovelId, fotos, podeEditar, podeExcluir }: { imovelId: string; fotos: Foto[]; podeEditar: boolean; podeExcluir: boolean }) {
  const [aberta, setAberta] = useState<number | null>(null)
  const [enviando, iniciar] = useTransition()
  const [arrastando, setArrastando] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  const enviar = (arquivos: FileList | null) => {
    if (!arquivos?.length) return
    const form = new FormData()
    for (const f of arquivos) form.append("fotos", f)
    iniciar(async () => {
      const r = await enviarFotos(imovelId, form)
      if (r.ok) toast.success(`${r.data!.enviadas} foto${r.data!.enviadas > 1 ? "s" : ""} adicionada${r.data!.enviadas > 1 ? "s" : ""}`)
      else toast.error(r.erro)
    })
  }

  const acao = (fn: () => Promise<{ ok: boolean; erro?: string }>, msg: string) =>
    iniciar(async () => {
      const r = await fn()
      if (r.ok) toast(msg)
      else toast.error(r.erro)
    })

  const atual = aberta != null ? fotos[aberta] : null

  return (
    <>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {fotos.map((f, i) => (
          <li key={f.id} className="group relative overflow-hidden rounded-sm">
            <button onClick={() => setAberta(i)} className="block w-full" aria-label={`Ampliar foto ${i + 1}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- fotos locais */}
              <img src={f.url} alt="" className="aspect-[4/3] w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" loading="lazy" />
            </button>
            {f.capa && <span className="pointer-events-none absolute top-2 left-2 bg-grafite/75 px-1.5 py-0.5 t-secao text-champanhe-fixo">Capa</span>}
            {podeEditar && (
              <div className="absolute top-1.5 right-1.5 flex gap-1 opacity-100 transition-opacity md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
                {!f.capa && (
                  <button
                    onClick={() => acao(() => definirCapa(f.id), "Capa atualizada")}
                    className="flex size-9 items-center justify-center bg-grafite/70 text-marfim backdrop-blur hover:bg-grafite/90 md:size-8"
                    aria-label="Usar como capa"
                    title="Usar como capa"
                  >
                    <Star className="size-4" aria-hidden />
                  </button>
                )}
                {podeExcluir && (
                  <button
                    onClick={() => acao(() => removerFoto(f.id), "Foto removida")}
                    className="flex size-9 items-center justify-center bg-grafite/70 text-erro-fixo backdrop-blur hover:bg-grafite/90 md:size-8"
                    aria-label="Remover foto"
                    title="Remover foto"
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
        {podeEditar && (
          <li>
            <button
              type="button"
              onClick={() => input.current?.click()}
              onDragOver={(e) => (e.preventDefault(), setArrastando(true))}
              onDragLeave={() => setArrastando(false)}
              onDrop={(e) => (e.preventDefault(), setArrastando(false), enviar(e.dataTransfer.files))}
              disabled={enviando}
              className={cn(
                "flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-sm border border-dashed border-line-strong text-ink-3 transition-colors hover:border-champanhe hover:text-ink-1",
                arrastando && "border-champanhe bg-champanhe-soft text-ink-1",
                enviando && "animate-pulse",
              )}
            >
              <ImagePlus className="size-6" aria-hidden />
              <span className="t-secao">{enviando ? "Enviando…" : "Adicionar fotos"}</span>
              <span className="hidden t-legenda md:block">ou arraste para cá</span>
            </button>
            <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden onChange={(e) => (enviar(e.target.files), (e.target.value = ""))} />
          </li>
        )}
      </ul>

      <Dialog open={aberta != null} onOpenChange={(o) => !o && setAberta(null)}>
        <DialogContent className="max-w-none gap-0 bg-grafite p-0 ring-0 sm:max-w-5xl sm:p-0">
          <DialogTitle className="sr-only">Foto {aberta != null ? aberta + 1 : ""} de {fotos.length}</DialogTitle>
          {atual && (
            <div className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element -- fotos locais */}
              <img src={atual.url} alt="" className="max-h-[80dvh] w-full object-contain" />
              {fotos.length > 1 && (
                <>
                  <button
                    onClick={() => setAberta((aberta! - 1 + fotos.length) % fotos.length)}
                    className="absolute top-1/2 left-2 flex size-11 -translate-y-1/2 items-center justify-center bg-grafite/60 text-marfim backdrop-blur"
                    aria-label="Foto anterior"
                  >
                    <ChevronLeft aria-hidden />
                  </button>
                  <button
                    onClick={() => setAberta((aberta! + 1) % fotos.length)}
                    className="absolute top-1/2 right-2 flex size-11 -translate-y-1/2 items-center justify-center bg-grafite/60 text-marfim backdrop-blur"
                    aria-label="Próxima foto"
                  >
                    <ChevronRight aria-hidden />
                  </button>
                </>
              )}
              <span className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-grafite/60 px-2 py-0.5 t-legenda t-valor text-marfim">
                {aberta! + 1} / {fotos.length}
              </span>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
