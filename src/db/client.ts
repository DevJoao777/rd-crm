import "server-only"
import { mkdirSync } from "node:fs"
import path from "node:path"
import { PGlite } from "@electric-sql/pglite"
import { drizzle } from "drizzle-orm/pglite"
import { migrate } from "drizzle-orm/pglite/migrator"
import * as schema from "./schema"
import { seed } from "./seed"
import { garantirPadroes } from "./padroes"
import { garantirUsuarioInicial } from "./usuario-inicial"

// Postgres embutido (PGlite) persistido em .data/. Uma única instância por
// processo: o hot reload do Next reavalia módulos, então guardamos no globalThis.
type DB = ReturnType<typeof drizzle<typeof schema>>

const globalForDb = globalThis as unknown as { __rdDb?: Promise<DB> }

async function createDb(): Promise<DB> {
  const dataDir = process.env.PGLITE_DATA_DIR ?? path.join(process.cwd(), ".data", "pglite")
  mkdirSync(dataDir, { recursive: true })
  const client = await PGlite.create(dataDir)
  const db = drizzle({ client, schema })
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") })
  await seed(db)
  await garantirPadroes(db)
  await garantirUsuarioInicial(db)
  return db
}

export function getDb(): Promise<DB> {
  globalForDb.__rdDb ??= createDb().catch((e) => {
    globalForDb.__rdDb = undefined // permite nova tentativa no próximo request
    throw e
  })
  return globalForDb.__rdDb
}

export type { DB }
/** Transação do Drizzle (todas as regras de domínio rodam dentro de uma). */
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0]
