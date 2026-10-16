import { and, eq } from "drizzle-orm"
import { NextResponse, type NextRequest } from "next/server"
import { getDb } from "@/db/client"
import * as s from "@/db/schema"
import { getUsuarioAtual, pode } from "@/lib/auth"
import { lerArquivo } from "@/server/arquivos"

/*
 * GET /api/arquivos/[id] — entrega um documento só para quem pode vê-lo.
 * Documento de imóvel: qualquer usuário logado. Documento de lead: quem vê o lead.
 * ?baixar=1 força o download em vez de abrir no navegador.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/arquivos/[id]">) {
  const u = await getUsuarioAtual()
  if (!u) return NextResponse.json({ erro: "Faça login." }, { status: 401 })
  const { id } = await ctx.params
  const db = await getDb()
  const [doc] = await db.select().from(s.documentos).where(eq(s.documentos.id, id))
  if (!doc) return NextResponse.json({ erro: "Documento não encontrado." }, { status: 404 })

  if (doc.leadId && !pode.verTodosLeads(u)) {
    const [acesso] = await db
      .select({ id: s.oportunidades.id })
      .from(s.oportunidades)
      .where(and(eq(s.oportunidades.leadId, doc.leadId), eq(s.oportunidades.corretorId, u.id)))
    if (!acesso) return NextResponse.json({ erro: "Sem acesso a este documento." }, { status: 403 })
  }

  let conteudo: Buffer
  try {
    conteudo = await lerArquivo(doc.caminho)
  } catch {
    return NextResponse.json({ erro: "Arquivo não encontrado no armazenamento." }, { status: 410 })
  }
  const disposicao = request.nextUrl.searchParams.get("baixar") ? "attachment" : "inline"
  return new NextResponse(new Uint8Array(conteudo), {
    headers: {
      "Content-Type": doc.mime,
      "Content-Length": String(conteudo.length),
      "Content-Disposition": `${disposicao}; filename*=UTF-8''${encodeURIComponent(doc.nome)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
