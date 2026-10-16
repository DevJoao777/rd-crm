"use client"

import { cn } from "cn"
import { Mail, Plus, Trash2 } from "lucide-react"
import { useRef, useState, useTransition } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import type { CanalMensagem, Etapa, ModeloMensagem } from "@/db/schema"
import { ETAPAS, nomeEtapa } from "@/lib/domain"
import { preencherModelo, VARIAVEIS, variaveisDesconhecidas, type ContextoMensagem } from "@/lib/mensagens"
import { excluirModelo, salvarModelo } from "@/server/acoes/configuracoes"
import { IconeWhatsApp } from "./acoes-contato"

type Rascunho = { id?: string; nome: string; canal: CanalMensagem; etapa: Etapa | null; assunto: string; corpo: string; ativo: boolean }
const NOVO: Rascunho = { nome: "", canal: "whatsapp", etapa: null, assunto: "", corpo: "", ativo: true }

const selectBase =
  "h-11 w-full border-0 border-b border-pedra/60 bg-transparent px-0 text-base text-ink-1 outline-none focus-visible:border-champanhe md:h-10 md:text-sm [&>option]:bg-surface-3"

export function EditorModelos({ modelos, exemplo }: { modelos: ModeloMensagem[]; exemplo: ContextoMensagem }) {
  const [editando, setEditando] = useState<Rascunho | null>(null)
  const grupos: [CanalMensagem, string][] = [
    ["whatsapp", "WhatsApp"],
    ["email", "E-mail"],
  ]
  return (
    <div className="flex flex-col gap-10">
      <div>
        <Button variant="primary" onClick={() => setEditando({ ...NOVO })}>
          <Plus aria-hidden /> Novo modelo
        </Button>
      </div>
      {grupos.map(([canal, rotulo]) => (
        <section key={canal} className="flex flex-col gap-3">
          <h2 className="flex items-center gap-2 border-b border-line pb-2 t-rotulo text-champanhe-ink">
            {canal === "whatsapp" ? <IconeWhatsApp className="size-3.5" /> : <Mail className="size-3.5" aria-hidden />}
            {rotulo}
          </h2>
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2">
            {modelos
              .filter((m) => m.canal === canal)
              .map((m) => (
                <li key={m.id}>
                  <button
                    onClick={() => setEditando({ id: m.id, nome: m.nome, canal: m.canal, etapa: m.etapa, assunto: m.assunto ?? "", corpo: m.corpo, ativo: m.ativo })}
                    className={cn("flex h-full w-full flex-col gap-2 border border-line bg-surface-2 p-4 text-left transition-colors hover:border-line-strong", !m.ativo && "opacity-60")}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink-1">{m.nome}</span>
                      <span className="t-secao text-[0.625rem] text-ink-3">{m.ativo ? (m.etapa ? nomeEtapa(m.etapa) : "Qualquer etapa") : "Pausado"}</span>
                    </span>
                    {m.assunto && <span className="t-legenda text-ink-2">{preencherModelo(m.assunto, exemplo)}</span>}
                    <span className="line-clamp-3 t-legenda whitespace-pre-line text-ink-3">{preencherModelo(m.corpo, exemplo)}</span>
                  </button>
                </li>
              ))}
          </ul>
        </section>
      ))}

      <Dialog open={Boolean(editando)} onOpenChange={(o) => !o && setEditando(null)}>
        <DialogContent className="sm:max-w-2xl">{editando && <FormModelo inicial={editando} exemplo={exemplo} onFechar={() => setEditando(null)} />}</DialogContent>
      </Dialog>
    </div>
  )
}

function FormModelo({ inicial, exemplo, onFechar }: { inicial: Rascunho; exemplo: ContextoMensagem; onFechar: () => void }) {
  const [m, setM] = useState(inicial)
  const [pendente, iniciar] = useTransition()
  const corpo = useRef<HTMLTextAreaElement>(null)
  const desconhecidas = variaveisDesconhecidas(`${m.assunto} ${m.corpo}`)

  const inserir = (chave: string) => {
    const el = corpo.current
    const texto = `{${chave}}`
    if (!el) return setM({ ...m, corpo: m.corpo + texto })
    const ini = el.selectionStart ?? m.corpo.length
    const fim = el.selectionEnd ?? m.corpo.length
    const novo = m.corpo.slice(0, ini) + texto + m.corpo.slice(fim)
    setM({ ...m, corpo: novo })
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(ini + texto.length, ini + texto.length)
    })
  }

  const salvar = () =>
    iniciar(async () => {
      const r = await salvarModelo({ ...m, assunto: m.canal === "email" ? m.assunto : null })
      if (!r.ok) return void toast.error(r.erro)
      toast.success("Modelo salvo")
      onFechar()
    })
  const excluir = () =>
    iniciar(async () => {
      if (!m.id) return onFechar()
      const r = await excluirModelo(m.id)
      if (!r.ok) return void toast.error(r.erro)
      toast("Modelo excluído")
      onFechar()
    })

  return (
    <>
      <DialogHeader>
        <DialogTitle>{m.id ? "Editar modelo" : "Novo modelo"}</DialogTitle>
        <DialogDescription>Escreva como a RD fala: calmo, preciso, sem exageros. Clique numa variável para inserir no texto.</DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 sm:grid-cols-3">
        <div className="flex flex-col gap-2 sm:col-span-1">
          <Label htmlFor="mod-nome">Nome</Label>
          <Input id="mod-nome" value={m.nome} onChange={(e) => setM({ ...m, nome: e.target.value })} placeholder="Pós-visita" />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="mod-canal">Canal</Label>
          <select id="mod-canal" value={m.canal} onChange={(e) => setM({ ...m, canal: e.target.value as CanalMensagem })} className={selectBase}>
            <option value="whatsapp">WhatsApp</option>
            <option value="email">E-mail</option>
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="mod-etapa">Sugerido na etapa</Label>
          <select id="mod-etapa" value={m.etapa ?? ""} onChange={(e) => setM({ ...m, etapa: (e.target.value || null) as Etapa | null })} className={selectBase}>
            <option value="">Qualquer etapa</option>
            {ETAPAS.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nome}
              </option>
            ))}
          </select>
        </div>
      </div>
      {m.canal === "email" && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="mod-assunto">Assunto</Label>
          <Input id="mod-assunto" value={m.assunto} onChange={(e) => setM({ ...m, assunto: e.target.value })} placeholder="{imovel} · ficha técnica" />
        </div>
      )}
      <div className="flex flex-col gap-2">
        <Label htmlFor="mod-corpo">Mensagem</Label>
        <Textarea id="mod-corpo" ref={corpo} value={m.corpo} onChange={(e) => setM({ ...m, corpo: e.target.value })} className="min-h-32" />
        <div className="flex flex-wrap gap-1.5">
          {VARIAVEIS.map((v) => (
            <button
              key={v.chave}
              type="button"
              onClick={() => inserir(v.chave)}
              title={v.descricao}
              className="min-h-9 border border-line px-2 font-mono text-[0.75rem] text-ink-2 transition-colors hover:border-champanhe hover:text-ink-1 md:min-h-8"
            >
              {`{${v.chave}}`}
            </button>
          ))}
        </div>
        {desconhecidas.length > 0 && <p className="t-legenda text-sla">Variável desconhecida: {desconhecidas.map((d) => `{${d}}`).join(", ")}.</p>}
      </div>
      <div className="flex flex-col gap-2 border-l border-champanhe bg-surface-1 p-4">
        <span className="t-secao text-ink-3">Prévia</span>
        {m.canal === "email" && m.assunto && <span className="text-sm font-semibold text-ink-1">{preencherModelo(m.assunto, exemplo)}</span>}
        <p className="text-sm whitespace-pre-line text-ink-2">{preencherModelo(m.corpo, exemplo) || "—"}</p>
      </div>
      <DialogFooter className="sm:justify-between">
        <div className="flex gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={m.ativo}
            onClick={() => setM({ ...m, ativo: !m.ativo })}
            className="h-10 border border-line px-3 t-secao text-ink-3 aria-checked:border-champanhe aria-checked:text-ink-1"
          >
            {m.ativo ? "Ativo" : "Pausado"}
          </button>
          {m.id && (
            <Button variant="ghost" size="icon" onClick={excluir} disabled={pendente} aria-label="Excluir modelo">
              <Trash2 aria-hidden />
            </Button>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onFechar}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={salvar} disabled={pendente || desconhecidas.length > 0}>
            Salvar modelo
          </Button>
        </div>
      </DialogFooter>
    </>
  )
}
