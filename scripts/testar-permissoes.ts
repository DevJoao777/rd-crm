/*
 * Teste das regras de visibilidade por papel, num banco temporário (não toca no .data).
 * Rodar: npm run test:permissoes
 */
import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"

const dir = mkdtempSync(path.join(os.tmpdir(), "rd-crm-teste-"))
process.env.PGLITE_DATA_DIR = dir
process.env.RD_ADMIN_EMAIL = ""

async function main() {
  const { getDb } = await import("../src/db/client")
  const { usuarios } = await import("../src/db/schema")
  const q = await import("../src/server/queries")
  const { pode } = await import("../src/lib/auth")

  const db = await getDb()
  const todos = await db.select().from(usuarios)
  const como = (email: string) => {
    const u = todos.find((x) => x.email === email)!
    return { id: u.id, nome: u.nome, email: u.email, papel: u.papel }
  }
  const admin = como("socio@rd.local")
  const preVenda = como("luana@rd.local")
  const corretor = como("marcos@rd.local")

  const funilAdmin = await q.getFunil(admin)
  const funilPre = await q.getFunil(preVenda)
  const funilCorretor = await q.getFunil(corretor)
  assert.equal(funilPre.length, funilAdmin.length, "pré-venda vê todos os leads (fila comum)")
  assert.ok(funilCorretor.length > 0 && funilCorretor.length < funilAdmin.length, "corretor vê só uma parte")

  const ids = new Set(funilCorretor.map((c) => c.id))
  const fora = funilAdmin.find((c) => !ids.has(c.id))!
  await assert.rejects(() => q.getOportunidade(corretor, fora.id), "corretor não abre lead que não é dele")

  const [imovel] = await q.getImoveis()
  assert.equal((await q.getImovel(corretor, imovel!.id)).privado, null, "corretor não vê proprietário/comissão")
  assert.equal((await q.getImovel(preVenda, imovel!.id)).privado, null, "pré-venda não vê proprietário/comissão")
  assert.ok((await q.getImovel(admin, imovel!.id)).privado, "sócio vê proprietário/comissão")

  assert.equal(pode.excluir(preVenda), false, "pré-venda não exclui")
  assert.equal(pode.excluir(corretor), false, "corretor não exclui")
  assert.equal(pode.criarLeads(corretor), false, "corretor não cadastra lead")
  assert.equal(pode.excluir(admin), true, "sócio exclui")

  console.log(`ok — admin ${funilAdmin.length} cards · pré-venda ${funilPre.length} · corretor ${funilCorretor.length}`)
}

main()
  .catch((e) => {
    console.error("FALHOU:", e.message)
    process.exitCode = 1
  })
  .finally(() => rmSync(dir, { recursive: true, force: true }))
