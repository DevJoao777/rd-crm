import { NextResponse } from "next/server"
import { getUsuarioAtual } from "@/lib/auth"
import { gerarXlsx } from "@/server/planilha"

/** GET /api/exportar/modelo-importacao — planilha modelo com as colunas que a importação reconhece. */
export async function GET() {
  const u = await getUsuarioAtual()
  if (!u) return NextResponse.json({ erro: "Faça login." }, { status: 401 })
  const xlsx = await gerarXlsx(
    "Leads",
    ["Nome", "Telefone", "E-mail", "Imóvel", "Origem", "Campanha", "Observação", "Data de entrada"],
    [
      ["Exemplo — apague esta linha", "(65) 99999-0000", "exemplo@email.com", "SUP-ITA-14", "Instagram", "Supremo Itália · set/26", "Pediu vídeo da área gourmet", "14/10/2026 09:30"],
    ],
  )
  return new NextResponse(new Uint8Array(xlsx), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="modelo-importacao-leads-rd.xlsx"',
      "Cache-Control": "private, no-store",
    },
  })
}
