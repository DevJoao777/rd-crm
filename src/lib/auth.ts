import "server-only"
import { randomBytes } from "node:crypto"
import { and, eq, gt, sql } from "drizzle-orm"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { connection } from "next/server"
import { cache } from "react"
import { getDb } from "@/db/client"
import { sessoes, usuarios, type Papel } from "@/db/schema"

/*
 * Autenticação local da fase sem Supabase: sessão opaca guardada no banco,
 * cookie httpOnly. Na migração, este arquivo é o único que muda (Supabase Auth).
 */

export const COOKIE_SESSAO = "rd_sessao"
const DURACAO_MS = 30 * 24 * 60 * 60 * 1000

export type UsuarioAtual = { id: string; nome: string; email: string; papel: Papel }

export const getUsuarioAtual = cache(async (): Promise<UsuarioAtual | null> => {
  const id = (await cookies()).get(COOKIE_SESSAO)?.value
  // Tudo que depende do usuário é dado de tempo real (SLA, tarefas do dia):
  // marca a renderização como dinâmica a partir daqui.
  await connection()
  if (!id) return null
  const db = await getDb()
  const [row] = await db
    .select({ id: usuarios.id, nome: usuarios.nome, email: usuarios.email, papel: usuarios.papel })
    .from(sessoes)
    .innerJoin(usuarios, eq(usuarios.id, sessoes.usuarioId))
    .where(and(eq(sessoes.id, id), gt(sessoes.expiraEm, sql`now()`), eq(usuarios.ativo, true)))
  return row ?? null
})

export async function exigirUsuario(): Promise<UsuarioAtual> {
  const u = await getUsuarioAtual()
  if (!u) redirect("/login")
  return u
}

export async function criarSessao(usuarioId: string) {
  const db = await getDb()
  const id = randomBytes(32).toString("base64url")
  const expiraEm = new Date(Date.now() + DURACAO_MS)
  await db.insert(sessoes).values({ id, usuarioId, expiraEm })
  ;(await cookies()).set(COOKIE_SESSAO, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiraEm,
  })
}

export async function encerrarSessao() {
  const jar = await cookies()
  const id = jar.get(COOKIE_SESSAO)?.value
  if (id) {
    const db = await getDb()
    await db.delete(sessoes).where(eq(sessoes.id, id))
  }
  jar.delete(COOKIE_SESSAO)
}

/* ─── Permissões ─────────────────────────────────────────────────────────
 * Admin (sócios): tudo, inclusive excluir, anonimizar e ver comissões/proprietário.
 * Pré-venda: todos os leads (equipe enxuta, fila comum), imóveis, tarefas.
 * Corretor: só as oportunidades em que é o corretor; imóveis sem dados privados.
 */
export const pode = {
  verDadosPrivados: (u: UsuarioAtual) => u.papel === "admin",
  excluir: (u: UsuarioAtual) => u.papel === "admin",
  editarImoveis: (u: UsuarioAtual) => u.papel !== "corretor",
  verTodosLeads: (u: UsuarioAtual) => u.papel !== "corretor",
  criarLeads: (u: UsuarioAtual) => u.papel !== "corretor",
}
