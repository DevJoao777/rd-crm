import bcrypt from "bcryptjs"
import { eq } from "drizzle-orm"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import * as s from "./schema"

/**
 * Garante o usuário administrador definido no .env.local (RD_ADMIN_EMAIL,
 * RD_ADMIN_SENHA, RD_ADMIN_NOME). Roda a cada subida do servidor: cria se não
 * existir e atualiza a senha se ela mudou no .env.local. A senha nunca fica no código.
 */
export async function garantirUsuarioInicial(db: PgliteDatabase<typeof s>) {
  const email = process.env.RD_ADMIN_EMAIL?.trim().toLowerCase()
  const senha = process.env.RD_ADMIN_SENHA
  if (!email || !senha) return
  const nome = process.env.RD_ADMIN_NOME?.trim() || email.split("@")[0]!

  const [existente] = await db.select().from(s.usuarios).where(eq(s.usuarios.email, email))
  if (existente) {
    if (!(await bcrypt.compare(senha, existente.senhaHash))) {
      await db.update(s.usuarios).set({ senhaHash: await bcrypt.hash(senha, 10) }).where(eq(s.usuarios.id, existente.id))
    }
    return
  }
  await db.insert(s.usuarios).values({ nome, email, papel: "admin", senhaHash: await bcrypt.hash(senha, 10) })
}
