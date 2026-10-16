import { defineConfig } from "drizzle-kit"

// As migrations geradas aqui são SQL Postgres puro: rodam no PGlite (local)
// e no Supabase (produção) sem alteração.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
})
