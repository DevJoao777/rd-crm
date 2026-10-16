import { after, NextResponse, type NextRequest } from "next/server"
import { ORIGENS } from "@/lib/domain"
import type { Origem } from "@/db/schema"
import { mesmoSegredo, tokenVerificacaoMeta, tokenWebhook } from "@/server/config"
import { processarLeadExterno, registrarEventoComErro, type LeadExterno } from "@/server/entrada"
import { assinaturaMetaValida, leadDoMeta, mudancasLeadgen } from "@/server/meta"
import { notificarNovoLead } from "@/server/notificacoes"

/*
 * POST /api/webhooks/leads
 *   1. Meta Lead Ads: corpo { object: "page", entry: [...] } com cabeçalho X-Hub-Signature-256.
 *   2. Formato genérico (landing pages, Make, Zapier): JSON ou formulário com o token
 *      em "Authorization: Bearer <token>", "X-RD-Token" ou "?token=".
 * GET /api/webhooks/leads — verificação de assinatura do webhook pelo Meta (hub.challenge).
 * Detalhes e exemplos: README, seção "Integrações".
 */

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-RD-Token",
}

// Limite simples por IP (por processo): protege contra envio em massa de formulário.
const acessos = new Map<string, number[]>()
function excedeuLimite(ip: string, max = 30, janelaMs = 60_000) {
  const agora = Date.now()
  if (acessos.size > 500) for (const [k, ts] of acessos) if (agora - ts[ts.length - 1]! >= janelaMs) acessos.delete(k)
  const recentes = (acessos.get(ip) ?? []).filter((t) => agora - t < janelaMs)
  recentes.push(agora)
  acessos.set(ip, recentes)
  return recentes.length > max
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS })
}

export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams
  if (p.get("hub.mode") === "subscribe" && mesmoSegredo(p.get("hub.verify_token"), await tokenVerificacaoMeta())) {
    return new NextResponse(p.get("hub.challenge") ?? "", { status: 200, headers: { "Content-Type": "text/plain" } })
  }
  return NextResponse.json({ erro: "Verificação inválida." }, { status: 403 })
}

export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local"
  if (excedeuLimite(ip)) return NextResponse.json({ erro: "Muitas requisições." }, { status: 429, headers: CORS })

  const bruto = await request.text()
  const tipo = request.headers.get("content-type") ?? ""
  const assinatura = request.headers.get("x-hub-signature-256")

  // ─── Meta Lead Ads ───────────────────────────────────────────────
  let json: unknown = null
  if (tipo.includes("json")) {
    try {
      json = JSON.parse(bruto)
    } catch {
      return NextResponse.json({ erro: "JSON inválido." }, { status: 400, headers: CORS })
    }
  }
  if (assinatura || (json as { object?: string } | null)?.object === "page") {
    if (!assinaturaMetaValida(bruto, assinatura)) {
      return NextResponse.json({ erro: "Assinatura do Meta inválida ou META_APP_SECRET não configurado." }, { status: 401 })
    }
    const novos: string[] = []
    for (const m of mudancasLeadgen(json)) {
      try {
        const lead = await leadDoMeta(m, json as Record<string, unknown>)
        const r = await processarLeadExterno(lead)
        if (r.status === "processado" && r.novo) novos.push(r.oportunidadeId)
      } catch (e) {
        // Registra o evento com erro e segue: aparece em Configurações → Integrações.
        await registrarEventoComErro("meta", m.leadgen_id, json as Record<string, unknown>, e instanceof Error ? e.message : String(e))
        console.error("[webhook meta]", e)
      }
    }
    after(() => Promise.all(novos.map((id) => notificarNovoLead(id).catch((e) => console.error("[push]", e)))))
    return NextResponse.json({ ok: true })
  }

  // ─── Formato genérico ────────────────────────────────────────────
  const token =
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    request.headers.get("x-rd-token") ??
    request.nextUrl.searchParams.get("token")
  let dados: Record<string, unknown>
  if (json) dados = json as Record<string, unknown>
  else if (tipo.includes("form")) dados = Object.fromEntries(new URLSearchParams(bruto))
  else return NextResponse.json({ erro: "Envie JSON ou formulário." }, { status: 415, headers: CORS })

  const tokenRecebido = token ?? (typeof dados.token === "string" ? dados.token : null)
  if (!mesmoSegredo(tokenRecebido, (await tokenWebhook()).valor)) {
    return NextResponse.json({ erro: "Token inválido." }, { status: 401, headers: CORS })
  }
  // Campo-armadilha para robôs: pessoas não preenchem um campo invisível.
  if (dados.website || dados._gotcha) return NextResponse.json({ ok: true }, { headers: CORS })

  const texto = (k: string) => (typeof dados[k] === "string" ? (dados[k] as string) : typeof dados[k] === "number" ? String(dados[k]) : null)
  const utm = Object.fromEntries(
    Object.entries(typeof dados.utm === "object" && dados.utm ? (dados.utm as Record<string, unknown>) : dados)
      .filter(([k, v]) => k.startsWith("utm_") && typeof v === "string")
      .map(([k, v]) => [k, v as string]),
  )
  const origemInformada = texto("origem") as Origem | null
  const origem: Origem = origemInformada && origemInformada in ORIGENS ? origemInformada : "landing_page"
  const consentiu = dados.consentimento === true || dados.consentimento === "true" || dados.consentimento === "on" || dados.consentimento === "1"

  const lead: LeadExterno = {
    fonte: origem === "landing_page" ? "landing_page" : "api",
    externoId: texto("id_externo"),
    nome: texto("nome") ?? texto("name") ?? "",
    telefone: texto("telefone") ?? texto("phone") ?? texto("whatsapp") ?? "",
    email: texto("email"),
    origem,
    campanha: texto("campanha") ?? utm.utm_campaign ?? null,
    pagina: texto("pagina") ?? request.headers.get("referer"),
    utm,
    mensagem: texto("mensagem"),
    codigoImovel: texto("imovel") ?? texto("codigo_imovel"),
    consentimento: consentiu
      ? { texto: texto("consentimento_texto"), origem: `Formulário ${texto("pagina") ?? "da landing page"}` }
      : null,
    payload: Object.fromEntries(Object.entries(dados).filter(([k]) => k !== "token")),
  }
  const r = await processarLeadExterno(lead)
  if (r.status === "processado" && r.novo) after(() => notificarNovoLead(r.oportunidadeId).catch((e) => console.error("[push]", e)))

  // Formulário HTML puro pode pedir redirecionamento para a página de obrigado.
  const redirecionar = texto("redirect")
  if (!json && redirecionar && /^https?:\/\//.test(redirecionar)) return NextResponse.redirect(redirecionar, 303)

  if (r.status === "erro") return NextResponse.json({ ok: false, erro: r.erro }, { status: 422, headers: CORS })
  return NextResponse.json(
    { ok: true, status: r.status, ...(r.status === "processado" ? { imovelIdentificado: r.imovelIdentificado } : {}) },
    { headers: CORS },
  )
}
