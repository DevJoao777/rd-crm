"use client"

import { Bell, BellOff, BellRing, Smartphone } from "lucide-react"
import { useRouter, usePathname } from "next/navigation"
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { chavePublicaPush, consultarAlertas, enviarPushTeste, removerInscricaoPush, salvarInscricaoPush } from "@/server/acoes/notificacoes"

function base64ParaBytes(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4)
  const bruto = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"))
  return Uint8Array.from(bruto, (c) => c.charCodeAt(0))
}

type Situacao = "carregando" | "sem_suporte" | "ios_instalar" | "negado" | "desligado" | "ligado"

const nomeDoAparelho = () => {
  const ua = navigator.userAgent
  const sistema = /iPhone|iPad/.test(ua) ? "iPhone" : /Android/.test(ua) ? "Android" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : "Navegador"
  const navegador = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : /Firefox\//.test(ua) ? "Firefox" : ""
  return `${sistema}${navegador ? ` · ${navegador}` : ""}`
}

async function registrarSw() {
  return navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" })
}

/*
 * Ativa as notificações push neste aparelho. No iPhone, só funciona com o CRM
 * instalado na tela de início (iOS 16.4+); o componente explica isso quando precisa.
 */
export function AtivarNotificacoes({ compacto }: { compacto?: boolean }) {
  const [situacao, setSituacao] = useState<Situacao>("carregando")
  const [endpoint, setEndpoint] = useState<string | null>(null)
  const [pendente, iniciar] = useTransition()

  useEffect(() => {
    let cancelado = false
    ;(async () => {
      const ios = /iPhone|iPad/.test(navigator.userAgent)
      const instalado = matchMedia("(display-mode: standalone)").matches
      let s: Situacao
      let ep: string | null = null
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) s = ios && !instalado ? "ios_instalar" : "sem_suporte"
      else if (Notification.permission === "denied") s = "negado"
      else {
        const reg = await registrarSw()
        const sub = await reg.pushManager.getSubscription()
        ep = sub?.endpoint ?? null
        s = sub ? "ligado" : "desligado"
      }
      if (!cancelado) {
        setEndpoint(ep)
        setSituacao(s)
      }
    })().catch(() => !cancelado && setSituacao("sem_suporte"))
    return () => {
      cancelado = true
    }
  }, [])

  const ativar = () =>
    iniciar(async () => {
      try {
        const permissao = await Notification.requestPermission()
        if (permissao !== "granted") return setSituacao(permissao === "denied" ? "negado" : "desligado")
        const reg = await registrarSw()
        await navigator.serviceWorker.ready
        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ParaBytes(await chavePublicaPush()) })
        const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } }
        const r = await salvarInscricaoPush({ endpoint: json.endpoint, keys: json.keys, dispositivo: nomeDoAparelho() })
        if (!r.ok) return void toast.error(r.erro)
        setEndpoint(json.endpoint)
        setSituacao("ligado")
        toast.success("Notificações ativadas neste aparelho")
      } catch (e) {
        console.error(e)
        toast.error("Não foi possível ativar as notificações neste navegador.")
      }
    })

  const desativar = () =>
    iniciar(async () => {
      const reg = await navigator.serviceWorker.getRegistration()
      const sub = await reg?.pushManager.getSubscription()
      await sub?.unsubscribe()
      if (endpoint) await removerInscricaoPush(endpoint)
      setEndpoint(null)
      setSituacao("desligado")
      toast("Notificações desativadas neste aparelho")
    })

  const testar = () =>
    iniciar(async () => {
      const r = await enviarPushTeste()
      if (r.ok) toast("Notificação de teste enviada")
      else toast.error(r.erro)
    })

  if (compacto) {
    if (situacao !== "desligado") return null
    return (
      <div className="flex flex-col gap-3 border border-line border-t-champanhe bg-surface-2 p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-start gap-3 text-sm text-ink-2">
          <BellRing className="mt-0.5 size-5 shrink-0 text-champanhe" aria-hidden />
          Receba um aviso no celular quando chegar lead, inclusive fora do expediente.
        </p>
        <Button variant="primary" size="sm" onClick={ativar} disabled={pendente}>
          Ativar notificações
        </Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {situacao === "carregando" && <p className="t-legenda text-ink-3">Verificando este aparelho…</p>}
      {situacao === "sem_suporte" && <p className="text-sm text-ink-2">Este navegador não recebe notificações push. Use Chrome, Edge, Firefox ou Safari atualizados.</p>}
      {situacao === "ios_instalar" && (
        <div className="flex gap-3 text-sm text-ink-2">
          <Smartphone className="mt-0.5 size-5 shrink-0 text-champanhe" aria-hidden />
          <p>
            No iPhone, as notificações só funcionam com o CRM instalado: toque em <strong className="font-semibold text-ink-1">Compartilhar</strong> e depois em{" "}
            <strong className="font-semibold text-ink-1">Adicionar à Tela de Início</strong>. Abra o CRM pelo ícone novo e volte aqui.
          </p>
        </div>
      )}
      {situacao === "negado" && (
        <p className="flex gap-3 text-sm text-ink-2">
          <BellOff className="mt-0.5 size-5 shrink-0 text-sla" aria-hidden />
          As notificações foram bloqueadas neste navegador. Libere nas configurações do site (ícone ao lado do endereço) e recarregue a página.
        </p>
      )}
      {situacao === "desligado" && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex gap-3 text-sm text-ink-2">
            <Bell className="mt-0.5 size-5 shrink-0 text-ink-3" aria-hidden />
            Desligadas neste aparelho.
          </p>
          <Button variant="primary" onClick={ativar} disabled={pendente}>
            Ativar neste aparelho
          </Button>
        </div>
      )}
      {situacao === "ligado" && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex gap-3 text-sm text-ink-2">
            <BellRing className="mt-0.5 size-5 shrink-0 text-ganho" aria-hidden />
            Ativas neste aparelho.
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={testar} disabled={pendente}>
              Enviar teste
            </Button>
            <Button variant="ghost" onClick={desativar} disabled={pendente}>
              Desativar
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

/* ─── Vigia de leads (navegador aberto) ─────────────────────────────── */

const visivel = () => document.visibilityState === "visible"
const assinarVisibilidade = (cb: () => void) => {
  document.addEventListener("visibilitychange", cb)
  return () => document.removeEventListener("visibilitychange", cb)
}

/*
 * A cada 30 segundos, pergunta ao servidor por leads novos sem contato. Lead que
 * apareceu desde a última consulta vira aviso na tela (e notificação do sistema,
 * se a aba estiver em segundo plano). Também atualiza a página aberta e o título da aba.
 */
export function VigiaLeads() {
  const router = useRouter()
  const pathname = usePathname()
  const naTela = useSyncExternalStore(assinarVisibilidade, visivel, () => true)
  const conhecidos = useRef<Set<string> | null>(null)
  const tituloBase = useRef<string | null>(null)

  useEffect(() => {
    let parado = false
    const consultar = async () => {
      try {
        const { novos } = await consultarAlertas()
        if (parado) return
        tituloBase.current ??= document.title.replace(/^\(\d+\)\s*/, "")
        const base = document.title.replace(/^\(\d+\)\s*/, "")
        document.title = novos.length ? `(${novos.length}) ${base}` : base
        const ids = new Set(novos.map((n) => n.id))
        if (conhecidos.current) {
          const chegaram = novos.filter((n) => !conhecidos.current!.has(n.id))
          for (const n of chegaram) {
            toast(`Novo lead: ${n.lead}`, {
              description: n.imovel ?? "Imóvel a definir",
              duration: 15_000,
              action: { label: "Abrir", onClick: () => router.push(`/oportunidades/${n.id}`) },
            })
            if (document.visibilityState === "hidden" && "Notification" in window && Notification.permission === "granted") {
              const reg = await navigator.serviceWorker?.getRegistration()
              reg?.showNotification("Novo lead", { body: `${n.lead} · ${n.imovel ?? "imóvel a definir"}`, tag: `lead-${n.id}`, icon: "/icones/rd-app-192.png", data: { url: `/oportunidades/${n.id}` } })
            }
          }
          if (chegaram.length && (pathname === "/" || pathname === "/funil")) router.refresh()
        }
        conhecidos.current = ids
      } catch {
        // Sem rede ou sessão expirada: tenta de novo no próximo ciclo.
      }
    }
    consultar()
    const id = setInterval(consultar, naTela ? 30_000 : 60_000)
    return () => {
      parado = true
      clearInterval(id)
    }
  }, [naTela, pathname, router])

  return null
}
