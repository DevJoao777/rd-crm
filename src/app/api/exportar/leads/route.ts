import { TZDate } from "@date-fns/tz"
import { format } from "date-fns"
import { NextResponse, type NextRequest } from "next/server"
import { getUsuarioAtual, pode } from "@/lib/auth"
import { escreverCsv } from "@/lib/csv"
import { FORMAS_PAGAMENTO, nomeEtapa, ORIGENS, PRAZOS_COMPRA, TEMPERATURAS } from "@/lib/domain"
import { msDeExpediente, TZ } from "@/lib/expediente"
import { telefoneLegivel } from "@/lib/format"
import { gerarXlsx } from "@/server/planilha"
import { getExportacaoLeads } from "@/server/queries"

/*
 * GET /api/exportar/leads?formato=xlsx|csv&etapa=<etapa>
 * Só sócios exportam (planilha com dados pessoais sai do controle do CRM — LGPD).
 */
export async function GET(request: NextRequest) {
  const u = await getUsuarioAtual()
  if (!u) return NextResponse.json({ erro: "Faça login." }, { status: 401 })
  if (!pode.verDadosPrivados(u)) return NextResponse.json({ erro: "Só sócios exportam a base de leads." }, { status: 403 })

  const formato = request.nextUrl.searchParams.get("formato") === "csv" ? "csv" : "xlsx"
  const etapa = request.nextUrl.searchParams.get("etapa") ?? undefined
  const rows = await getExportacaoLeads(u, etapa)

  const data = (d: Date | null) => (d ? format(new TZDate(d, TZ), "dd/MM/yyyy HH:mm") : "")
  const colunas = [
    "Nome",
    "Telefone",
    "E-mail",
    "Imóvel",
    "Código",
    "Etapa",
    "Temperatura",
    "Origem",
    "Campanha",
    "Responsável",
    "Corretor",
    "Entrada",
    "Primeiro contato",
    "Tempo de resposta (min de expediente)",
    "Motivo da perda",
    "Capacidade de compra (R$)",
    "Forma de pagamento",
    "Prazo",
    "Consentimento LGPD",
  ]
  // Importado de planilha: o primeiro contato aconteceu antes do CRM e não tem horário real.
  const importado = (r: (typeof rows)[number]) => r.origemDetalhe?.fonte === "planilha"
  const linhas = rows.map((r) => [
    r.nome,
    telefoneLegivel(r.telefone),
    r.email ?? "",
    r.imovel ?? "A definir",
    r.codigo ?? "",
    nomeEtapa(r.etapa),
    r.temperatura ? TEMPERATURAS[r.temperatura] : "",
    ORIGENS[r.origem],
    r.origemDetalhe?.campanha ?? "",
    r.responsavel ?? "",
    r.corretor ?? "",
    data(r.entrouEm),
    importado(r) ? "" : data(r.primeiroContatoEm),
    r.primeiroContatoEm && !importado(r) ? Math.round(msDeExpediente(r.entrouEm, r.primeiroContatoEm) / 60000) : "",
    r.motivoPerda ?? "",
    r.capacidadeCompra ?? "",
    r.formaPagamento ? FORMAS_PAGAMENTO[r.formaPagamento] : "",
    r.prazoCompra ? PRAZOS_COMPRA[r.prazoCompra] : "",
    data(r.consentimentoEm),
  ])

  const nome = `leads-rd-${format(new TZDate(new Date(), TZ), "yyyy-MM-dd")}${etapa ? `-${etapa}` : ""}`
  if (formato === "csv") {
    return new NextResponse(escreverCsv(colunas, linhas), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${nome}.csv"`,
        "Cache-Control": "private, no-store",
      },
    })
  }
  const xlsx = await gerarXlsx("Leads", colunas, linhas)
  return new NextResponse(new Uint8Array(xlsx), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nome}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  })
}
