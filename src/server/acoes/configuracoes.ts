"use server"

import { eq } from "drizzle-orm"
import { refresh } from "next/cache"
import { after } from "next/server"
import { z } from "zod"
import { getDb } from "@/db/client"
import * as s from "@/db/schema"
import { exigirUsuario, pode } from "@/lib/auth"
import { variaveisDesconhecidas } from "@/lib/mensagens"
import { falha, type Resultado } from "../acesso"
import { regenerarTokenWebhook } from "../config"
import { processarLeadExterno } from "../entrada"
import { notificarNovoLead } from "../notificacoes"

async function exigirAdmin() {
  const u = await exigirUsuario()
  return pode.verDadosPrivados(u) ? u : null
}

/* ─── Cadências ─────────────────────────────────────────────────────── */

const regraSchema = z.object({
  id: z.uuid().optional(),
  etapa: z.enum(s.etapaEnum.enumValues).refine((e) => e !== "ganho" && e !== "perdido", "Ganho e Perdido não têm cadência."),
  diasUteis: z.number().int().min(0, "Mínimo de 0 dias.").max(120, "Máximo de 120 dias úteis."),
  hora: z.number().int().min(7, "Entre 7h e 20h.").max(20, "Entre 7h e 20h."),
  titulo: z.string().trim().min(3, "Dê um título para a tarefa.").max(120),
  para: z.enum(["responsavel", "corretor"]),
  ativo: z.boolean(),
})

export async function salvarRegraCadencia(input: z.input<typeof regraSchema>): Promise<Resultado> {
  if (!(await exigirAdmin())) return falha("Só sócios editam as cadências.")
  const parsed = regraSchema.safeParse(input)
  if (!parsed.success) return falha(parsed.error.issues[0]?.message ?? "Dados inválidos.")
  const { id, ...dados } = parsed.data
  const db = await getDb()
  if (id) await db.update(s.cadenciaRegras).set(dados).where(eq(s.cadenciaRegras.id, id))
  else await db.insert(s.cadenciaRegras).values(dados)
  refresh()
  return { ok: true }
}

export async function excluirRegraCadencia(id: string): Promise<Resultado> {
  if (!(await exigirAdmin())) return falha("Só sócios editam as cadências.")
  const db = await getDb()
  await db.delete(s.cadenciaRegras).where(eq(s.cadenciaRegras.id, id))
  refresh()
  return { ok: true }
}

/* ─── Modelos de mensagem ───────────────────────────────────────────── */

const modeloSchema = z.object({
  id: z.uuid().optional(),
  nome: z.string().trim().min(2, "Dê um nome ao modelo.").max(60),
  canal: z.enum(s.canalMensagemEnum.enumValues),
  etapa: z.enum(s.etapaEnum.enumValues).nullable(),
  assunto: z.string().trim().max(150).nullable(),
  corpo: z.string().trim().min(10, "Escreva a mensagem.").max(4000),
  ativo: z.boolean(),
})

export async function salvarModelo(input: z.input<typeof modeloSchema>): Promise<Resultado> {
  if (!(await exigirAdmin())) return falha("Só sócios editam os modelos.")
  const parsed = modeloSchema.safeParse(input)
  if (!parsed.success) return falha(parsed.error.issues[0]?.message ?? "Dados inválidos.")
  const { id, ...dados } = parsed.data
  const erradas = variaveisDesconhecidas(`${dados.assunto ?? ""} ${dados.corpo}`)
  if (erradas.length) return falha(`Variável desconhecida: ${erradas.map((v) => `{${v}}`).join(", ")}.`)
  if (dados.canal === "email" && !dados.assunto) return falha("E-mail precisa de assunto.")
  const db = await getDb()
  const valores = { ...dados, assunto: dados.canal === "email" ? dados.assunto : null, atualizadoEm: new Date() }
  if (id) await db.update(s.modelosMensagem).set(valores).where(eq(s.modelosMensagem.id, id))
  else await db.insert(s.modelosMensagem).values(valores)
  refresh()
  return { ok: true }
}

export async function excluirModelo(id: string): Promise<Resultado> {
  if (!(await exigirAdmin())) return falha("Só sócios editam os modelos.")
  const db = await getDb()
  await db.delete(s.modelosMensagem).where(eq(s.modelosMensagem.id, id))
  refresh()
  return { ok: true }
}

/* ─── Integrações ───────────────────────────────────────────────────── */

const mapeamentoSchema = z.object({
  tipo: z.enum(["formulario", "campanha", "conjunto", "anuncio"]),
  chave: z
    .string()
    .trim()
    .regex(/^\d{5,25}$/, "Cole o ID numérico do Meta (só números)."),
  rotulo: z.string().trim().max(120).optional(),
  imovelId: z.uuid({ error: "Escolha o imóvel." }),
})

export async function salvarMapeamento(input: z.input<typeof mapeamentoSchema>): Promise<Resultado> {
  if (!(await exigirAdmin())) return falha("Só sócios editam as integrações.")
  const parsed = mapeamentoSchema.safeParse(input)
  if (!parsed.success) return falha(parsed.error.issues[0]?.message ?? "Dados inválidos.")
  const db = await getDb()
  await db
    .insert(s.integracaoMapeamentos)
    .values({ fonte: "meta", ...parsed.data, rotulo: parsed.data.rotulo || null })
    .onConflictDoUpdate({
      target: [s.integracaoMapeamentos.fonte, s.integracaoMapeamentos.tipo, s.integracaoMapeamentos.chave],
      set: { imovelId: parsed.data.imovelId, rotulo: parsed.data.rotulo || null },
    })
  refresh()
  return { ok: true }
}

export async function excluirMapeamento(id: string): Promise<Resultado> {
  if (!(await exigirAdmin())) return falha("Só sócios editam as integrações.")
  const db = await getDb()
  await db.delete(s.integracaoMapeamentos).where(eq(s.integracaoMapeamentos.id, id))
  refresh()
  return { ok: true }
}

export async function gerarNovoTokenWebhook(): Promise<Resultado> {
  if (!(await exigirAdmin())) return falha("Só sócios editam as integrações.")
  if (process.env.WEBHOOK_TOKEN) return falha("O token vem da variável WEBHOOK_TOKEN. Troque-o no ambiente.")
  await regenerarTokenWebhook()
  refresh()
  return { ok: true }
}

const simulacaoSchema = z.object({
  nome: z.string().trim().min(2, "Informe o nome."),
  telefone: z.string().trim().min(8, "Informe o telefone."),
  email: z.union([z.email("E-mail inválido."), z.literal("")]).optional(),
  origem: z.enum(["meta_form", "landing_page"]),
  campanha: z.string().trim().max(200).optional(),
  mensagem: z.string().trim().max(2000).optional(),
})

/** Faz um lead percorrer exatamente o caminho do webhook (sem Meta conectado). */
export async function simularLead(input: z.input<typeof simulacaoSchema>): Promise<Resultado<{ oportunidadeId?: string; status: string }>> {
  if (!(await exigirAdmin())) return falha("Só sócios usam o simulador.")
  const parsed = simulacaoSchema.safeParse(input)
  if (!parsed.success) return falha(parsed.error.issues[0]?.message ?? "Dados inválidos.")
  const d = parsed.data
  const r = await processarLeadExterno({
    fonte: "simulador",
    nome: d.nome,
    telefone: d.telefone,
    email: d.email || null,
    origem: d.origem,
    campanha: d.campanha || null,
    formulario: d.origem === "meta_form" ? d.campanha || null : null,
    mensagem: d.mensagem || null,
    consentimento: { texto: "Consentimento simulado (teste).", origem: "Simulador de integrações" },
    payload: { ...d, simulado: true },
  })
  if (r.status === "erro") return falha(r.erro)
  if (r.status === "processado" && r.novo) after(() => notificarNovoLead(r.oportunidadeId).catch((e) => console.error("[push]", e)))
  refresh()
  const status = r.status === "processado" ? (r.imovelIdentificado ? "processado" : "a_definir") : r.status
  return { ok: true, data: { status, oportunidadeId: r.oportunidadeId } }
}
