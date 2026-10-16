import path from "node:path"
import { PGlite } from "@electric-sql/pglite"
import { drizzle } from "drizzle-orm/pglite"
import { migrate } from "drizzle-orm/pglite/migrator"
import * as schema from "../src/db/schema"
import { seed } from "../src/db/seed"

// Sobe um banco em memória, aplica migrations e seed, e imprime contagens.
async function main() {
  const client = await PGlite.create()
  const db = drizzle({ client, schema })
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") })
  await seed(db)
  const r = await client.query<{ etapa: string; n: number }>(
    "select etapa, count(*)::int n from oportunidades group by etapa order by etapa",
  )
  console.table(r.rows)
  for (const t of ["usuarios", "imoveis", "leads", "interacoes", "tarefas", "visitas", "etapas_historico"]) {
    const c = await client.query<{ n: number }>(`select count(*)::int n from ${t}`)
    console.log(t, c.rows[0]!.n)
  }
  await client.close()
}
main()
