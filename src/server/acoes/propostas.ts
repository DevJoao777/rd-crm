"use server"

import { eq } from "drizzle-orm"
import { refresh } from "next/cache"
import { z } from "zod"
import { getDb } from "@/db/client"
import * as s from "@/db/schema"
import { exigirUsuario, pode } from "@/lib/auth"
import { PROPOSTA_EM_ABERTO } from "@/lib/domain"
import { carregarOportunidade, falha, type Resultado } from "../acesso"
import { registrarProposta, responderProposta } from "../dominio"

const valor = (rotulo: string) => z.number({ error: `Informe ${rotulo}.` }).positive(`Informe ${rotulo}.`).max(1_000_000_000)
const opcional = z.number().nonnegative().max(1_000_000_000).nullable().optional()

const propostaSchema = z.object({
  oportunidadeId: z.uuid(),
  valor: valor("o valor da proposta"),
  formaPagamento: z.enum(s.formaPagamentoEnum.enumValues).nullable().optional(),
  entrada: opcional,
  valorPermuta: opcional,
  permutaDescricao: z.string().trim().max(500).nullable().optional(),
  condicoes: z.string().trim().max(4000).nullable().optional(),
  validaAte: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data de validade inválida.")
    .nullable()
    .optional(),
})

/** Registra a proposta do cliente no card (substitui a que estiver em jogo). */
export async function criarProposta(input: z.input<typeof propostaSchema>): Promise<Resultado<{ id: string }>> {
  const u = await exigirUsuario()
  const parsed = propostaSchema.safeParse(input)
  if (!parsed.success) return falha(parsed.error.issues[0]?.message ?? "Dados inválidos.")
  const { oportunidadeId, ...d } = parsed.data
  const op = await carregarOportunidade(u, oportunidadeId)
  if (!op) return falha("Sem acesso a esse lead.")
  if (!op.imovelId) return falha("Defina o imóvel do card antes de registrar a proposta.")
  if (op.etapa === "ganho" || op.etapa === "perdido") return falha("Este card já foi fechado. Mova-o de volta para uma etapa ativa antes.")
  if ((d.entrada ?? 0) + (d.valorPermuta ?? 0) > d.valor) return falha("Entrada e permuta somadas passam do valor da proposta.")
  const db = await getDb()
  const p = await db.transaction((tx) => registrarProposta(tx, u, op, d))
  refresh()
  return { ok: true, data: { id: p.id } }
}

const respostaSchema = z.discriminatedUnion("acao", [
  z.object({ acao: z.literal("contraproposta"), valor: valor("o valor da contraproposta") }),
  z.object({ acao: z.literal("aceita"), valor: valor("o valor fechado").optional() }),
  z.object({ acao: z.literal("recusada"), motivo: z.string().trim().max(500).optional() }),
  z.object({ acao: z.literal("cancelada") }),
])

/** Contraproposta, aceite, recusa ou cancelamento de uma proposta em jogo. */
export async function responderPropostaAcao(propostaId: string, input: z.input<typeof respostaSchema>): Promise<Resultado> {
  const u = await exigirUsuario()
  const parsed = respostaSchema.safeParse(input)
  if (!parsed.success) return falha(parsed.error.issues[0]?.message ?? "Dados inválidos.")
  const db = await getDb()
  const [proposta] = await db.select().from(s.propostas).where(eq(s.propostas.id, propostaId))
  if (!proposta) return falha("Proposta não encontrada.")
  const op = await carregarOportunidade(u, proposta.oportunidadeId)
  if (!op) return falha("Sem acesso a esse lead.")
  if (!PROPOSTA_EM_ABERTO.includes(proposta.status)) return falha("Esta proposta já foi respondida.")
  await db.transaction((tx) => responderProposta(tx, u, proposta, op, parsed.data))
  refresh()
  return { ok: true }
}

/** Exclui uma proposta registrada por engano (só sócios). */
export async function excluirProposta(propostaId: string): Promise<Resultado> {
  const u = await exigirUsuario()
  if (!pode.excluir(u)) return falha("Só sócios (Admin) excluem propostas.")
  const db = await getDb()
  await db.delete(s.propostas).where(eq(s.propostas.id, propostaId))
  refresh()
  return { ok: true }
}
