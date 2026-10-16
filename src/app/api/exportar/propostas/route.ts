import { TZDate } from "@date-fns/tz"
import { format } from "date-fns"
import { NextResponse, type NextRequest } from "next/server"
import { getUsuarioAtual, pode } from "@/lib/auth"
import { escreverCsv } from "@/lib/csv"
import { comparacaoProposta, FORMAS_PAGAMENTO, nomeEtapa, STATUS_PROPOSTA } from "@/lib/domain"
import { TZ } from "@/lib/expediente"
import { gerarXlsx } from "@/server/planilha"
import { getPropostas } from "@/server/queries"

/*
 * GET /api/exportar/propostas?formato=xlsx|csv&filtro=todas
 * Relatório de propostas (só sócios, como a exportação de leads).
 */
export async function GET(request: NextRequest) {
  const u = await getUsuarioAtual()
  if (!u) return NextResponse.json({ erro: "Faça login." }, { status: 401 })
  if (!pode.verDadosPrivados(u)) return NextResponse.json({ erro: "Só sócios exportam relatórios." }, { status: 403 })

  const formato = request.nextUrl.searchParams.get("formato") === "csv" ? "csv" : "xlsx"
  const todas = request.nextUrl.searchParams.get("filtro") === "todas"
  const rows = await getPropostas(u, todas ? "todas" : "abertas")
  const data = (d: Date | null) => (d ? format(new TZDate(d, TZ), "dd/MM/yyyy") : "")
  const pct = (v: number, anunciado: number) => Math.round(comparacaoProposta(v, anunciado).pct * 1000) / 10

  const colunas = [
    "Data",
    "Cliente",
    "Imóvel",
    "Código",
    "Valor anunciado (R$)",
    "Proposta (R$)",
    "Diferença (%)",
    "Contraproposta (R$)",
    "Fechado (R$)",
    "Forma de pagamento",
    "Situação",
    "Válida até",
    "Respondida em",
    "Etapa do card",
    "Registrada por",
  ]
  const linhas = rows.map((r) => [
    data(r.criadoEm),
    r.lead,
    r.imovel.titulo,
    r.imovel.codigo,
    r.valorAnunciado,
    r.valor,
    pct(r.valor, r.valorAnunciado),
    r.valorContraproposta ?? "",
    r.valorFechado ?? "",
    r.formaPagamento ? FORMAS_PAGAMENTO[r.formaPagamento] : "",
    STATUS_PROPOSTA[r.status],
    r.validaAte ? `${r.validaAte.slice(8, 10)}/${r.validaAte.slice(5, 7)}/${r.validaAte.slice(0, 4)}` : "",
    data(r.respondidaEm),
    nomeEtapa(r.etapa),
    r.criadoPor ?? "",
  ])

  const nome = `propostas-rd-${format(new TZDate(new Date(), TZ), "yyyy-MM-dd")}${todas ? "" : "-em-aberto"}`
  if (formato === "csv") {
    return new NextResponse(escreverCsv(colunas, linhas), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${nome}.csv"`,
        "Cache-Control": "private, no-store",
      },
    })
  }
  const xlsx = await gerarXlsx("Propostas", colunas, linhas)
  return new NextResponse(new Uint8Array(xlsx), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nome}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  })
}
