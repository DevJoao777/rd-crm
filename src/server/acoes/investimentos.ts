"use server"

import { eq } from "drizzle-orm"
import { refresh } from "next/cache"
import { z } from "zod"
import { getDb } from "@/db/client"
import * as s from "@/db/schema"
import { exigirUsuario, pode } from "@/lib/auth"
import { falha, type Resultado } from "../acesso"

const investimentoSchema = z.object({
  mes: z.string().regex(/^\d{4}-\d{2}$/, "Escolha o mês."),
  origem: z.enum(s.origemEnum.enumValues),
  campanha: z.string().trim().max(200).default(""),
  valor: z.number({ error: "Informe o valor investido." }).positive("Informe o valor investido.").max(100_000_000),
})

/** Lança (ou corrige) o investimento de uma campanha no mês. Base do custo por lead. */
export async function salvarInvestimento(input: z.input<typeof investimentoSchema>): Promise<Resultado> {
  const u = await exigirUsuario()
  if (!pode.verDadosPrivados(u)) return falha("Só sócios lançam investimento.")
  const parsed = investimentoSchema.safeParse(input)
  if (!parsed.success) return falha(parsed.error.issues[0]?.message ?? "Dados inválidos.")
  const { mes, origem, campanha, valor } = parsed.data
  const db = await getDb()
  await db
    .insert(s.investimentos)
    .values({ mes: `${mes}-01`, origem, campanha, valor, criadoPorId: u.id })
    .onConflictDoUpdate({ target: [s.investimentos.mes, s.investimentos.origem, s.investimentos.campanha], set: { valor, criadoPorId: u.id } })
  refresh()
  return { ok: true }
}

export async function excluirInvestimento(id: string): Promise<Resultado> {
  const u = await exigirUsuario()
  if (!pode.verDadosPrivados(u)) return falha("Só sócios lançam investimento.")
  const db = await getDb()
  await db.delete(s.investimentos).where(eq(s.investimentos.id, id))
  refresh()
  return { ok: true }
}
