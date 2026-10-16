"use server"

import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { randomUUID } from "node:crypto"
import bcrypt from "bcryptjs"
import { and, eq, inArray, isNull, sql } from "drizzle-orm"
import { refresh } from "next/cache"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { z } from "zod"
import { getDb } from "@/db/client"
import * as s from "@/db/schema"
import type { Etapa, InteracaoTipo } from "@/db/schema"
import { criarSessao, encerrarSessao, exigirUsuario, pode } from "@/lib/auth"
import { TIPOS_CONTATO } from "@/lib/domain"
import { dataHoraCuiaba, TZ } from "@/lib/expediente"
import { normalizarTelefone } from "@/lib/format"
import { agendarConfirmacaoVisita, aplicarMudancaEtapa, gerarCadencia, registrarEntradaLead } from "./dominio"

import { carregarOportunidade, falha, type Resultado } from "./acesso"
import { removerArquivo } from "./arquivos"

export type { Resultado }

/* ─── Sessão ────────────────────────────────────────────────────────── */

// Tentativas de login por IP (por processo): 10 erros em 15 minutos bloqueiam até a janela passar.
const tentativas = new Map<string, number[]>()
const JANELA_LOGIN_MS = 15 * 60_000

export async function entrar(_prev: Resultado | null, form: FormData): Promise<Resultado> {
  const email = String(form.get("email") ?? "").trim().toLowerCase()
  const senha = String(form.get("senha") ?? "")
  const de = String(form.get("de") ?? "/")
  if (!email || !senha) return falha("Informe e-mail e senha.")
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local"
  const agora = Date.now()
  const erros = (tentativas.get(ip) ?? []).filter((t) => agora - t < JANELA_LOGIN_MS)
  if (erros.length >= 10) return falha("Muitas tentativas. Aguarde 15 minutos e tente de novo.")
  // Com o CRM aberto na internet (RD_PUBLICO=1), as contas de exemplo (@rd.local, senha pública no README) não entram.
  const bloqueada = process.env.RD_PUBLICO === "1" && email.endsWith("@rd.local")
  const db = await getDb()
  const [u] = bloqueada ? [] : await db.select().from(s.usuarios).where(and(eq(s.usuarios.email, email), eq(s.usuarios.ativo, true)))
  if (!u || !(await bcrypt.compare(senha, u.senhaHash))) {
    tentativas.set(ip, [...erros, agora])
    return falha("E-mail ou senha incorretos.")
  }
  tentativas.delete(ip)
  await criarSessao(u.id)
  // Só caminhos internos: "//site" e "/\site" levariam para fora.
  redirect(/^\/(?![/\\])/.test(de) ? de : "/")
}

export async function sair() {
  await encerrarSessao()
  redirect("/login")
}

/* ─── Funil ─────────────────────────────────────────────────────────── */

const moverSchema = z.object({
  id: z.uuid(),
  para: z.enum(s.etapaEnum.enumValues),
  motivoPerda: z.string().trim().min(1).optional(),
})

export async function moverEtapa(input: z.input<typeof moverSchema>): Promise<Resultado> {
  const u = await exigirUsuario()
  const parsed = moverSchema.safeParse(input)
  if (!parsed.success) return falha("Dados inválidos.")
  const { id, para, motivoPerda } = parsed.data
  if (para === "perdido" && !motivoPerda) return falha("Informe o motivo da perda.")
  const op = await carregarOportunidade(u, id)
  if (!op) return falha("Esse lead não existe mais ou você não tem acesso.")
  if (op.etapa === para) return { ok: true }
  const db = await getDb()
  await db.transaction((tx) => aplicarMudancaEtapa(tx, u, op, para, motivoPerda))
  refresh()
  return { ok: true }
}

export async function assumirLead(id: string): Promise<Resultado> {
  const u = await exigirUsuario()
  if (u.papel === "corretor") return falha("Só a pré-venda e os sócios assumem leads novos.")
  const db = await getDb()
  const [op] = await db
    .update(s.oportunidades)
    .set({ responsavelId: u.id })
    .where(and(eq(s.oportunidades.id, id), isNull(s.oportunidades.responsavelId)))
    .returning()
  if (!op) return falha("Outra pessoa já assumiu esse lead.")
  await db.insert(s.interacoes).values({
    leadId: op.leadId,
    oportunidadeId: op.id,
    tipo: "sistema",
    descricao: `${u.nome} assumiu o atendimento.`,
    autorId: u.id,
  })
  refresh()
  return { ok: true }
}

const interacaoSchema = z.object({
  oportunidadeId: z.uuid(),
  tipo: z.enum(["ligacao", "whatsapp", "email", "nota"]),
  descricao: z.string().trim().min(1, "Escreva o que aconteceu.").max(4000),
})

/** Registra uma interação. Contato (ligação, WhatsApp, e-mail) num lead novo para o SLA, assume e move para "Primeiro contato". */
export async function registrarInteracao(input: z.input<typeof interacaoSchema>): Promise<Resultado> {
  const u = await exigirUsuario()
  const parsed = interacaoSchema.safeParse(input)
  if (!parsed.success) return falha(parsed.error.issues[0]?.message ?? "Dados inválidos.")
  const { oportunidadeId, tipo, descricao } = parsed.data
  const op = await carregarOportunidade(u, oportunidadeId)
  if (!op) return falha("Esse lead não existe mais ou você não tem acesso.")
  const db = await getDb()
  await db.transaction(async (tx) => {
    await tx.insert(s.interacoes).values({ leadId: op.leadId, oportunidadeId: op.id, tipo, descricao, autorId: u.id })
    if (TIPOS_CONTATO.includes(tipo as InteracaoTipo) && op.etapa === "novo") {
      await aplicarMudancaEtapa(tx, u, op, "primeiro_contato")
    } else if (TIPOS_CONTATO.includes(tipo as InteracaoTipo) && !op.primeiroContatoEm) {
      await tx.update(s.oportunidades).set({ primeiroContatoEm: new Date() }).where(eq(s.oportunidades.id, op.id))
    }
  })
  refresh()
  return { ok: true }
}

const temperaturaSchema = z.object({ id: z.uuid(), temperatura: z.enum(s.temperaturaEnum.enumValues).nullable() })

export async function definirTemperatura(input: z.input<typeof temperaturaSchema>): Promise<Resultado> {
  const u = await exigirUsuario()
  const parsed = temperaturaSchema.safeParse(input)
  if (!parsed.success) return falha("Dados inválidos.")
  const op = await carregarOportunidade(u, parsed.data.id)
  if (!op) return falha("Sem acesso a esse lead.")
  const db = await getDb()
  await db.update(s.oportunidades).set({ temperatura: parsed.data.temperatura }).where(eq(s.oportunidades.id, op.id))
  refresh()
  return { ok: true }
}

const atribuicaoSchema = z.object({
  id: z.uuid(),
  campo: z.enum(["responsavelId", "corretorId"]),
  usuarioId: z.uuid().nullable(),
})

export async function atribuir(input: z.input<typeof atribuicaoSchema>): Promise<Resultado> {
  const u = await exigirUsuario()
  if (u.papel === "corretor") return falha("Sem permissão para reatribuir.")
  const parsed = atribuicaoSchema.safeParse(input)
  if (!parsed.success) return falha("Dados inválidos.")
  const db = await getDb()
  await db.update(s.oportunidades).set({ [parsed.data.campo]: parsed.data.usuarioId }).where(eq(s.oportunidades.id, parsed.data.id))
  refresh()
  return { ok: true }
}

/* ─── Qualificação ──────────────────────────────────────────────────── */

const qualificacaoSchema = z.object({
  leadId: z.uuid(),
  capacidadeCompra: z.coerce.number().positive().nullable(),
  formaPagamento: z.enum(s.formaPagamentoEnum.enumValues).nullable(),
  prazoCompra: z.enum(s.prazoCompraEnum.enumValues).nullable(),
  motivacao: z.string().trim().max(2000).nullable(),
  temPermuta: z.boolean().nullable(),
  permutaDescricao: z.string().trim().max(2000).nullable(),
  email: z.union([z.email("E-mail inválido."), z.literal("")]).nullable(),
})

export async function salvarQualificacao(input: z.input<typeof qualificacaoSchema>): Promise<Resultado> {
  const u = await exigirUsuario()
  const parsed = qualificacaoSchema.safeParse(input)
  if (!parsed.success) return falha(parsed.error.issues[0]?.message ?? "Dados inválidos.")
  const { leadId, email, ...dados } = parsed.data
  const db = await getDb()
  if (!pode.verTodosLeads(u)) {
    const [ok] = await db
      .select({ id: s.oportunidades.id })
      .from(s.oportunidades)
      .where(and(eq(s.oportunidades.leadId, leadId), eq(s.oportunidades.corretorId, u.id)))
    if (!ok) return falha("Sem acesso a esse lead.")
  }
  await db
    .update(s.leads)
    .set({ ...dados, email: email || null, permutaDescricao: dados.temPermuta ? dados.permutaDescricao : null })
    .where(eq(s.leads.id, leadId))
  refresh()
  return { ok: true }
}

/* ─── Tarefas ───────────────────────────────────────────────────────── */

const tarefaSchema = z.object({
  oportunidadeId: z.uuid().nullable(),
  titulo: z.string().trim().min(2, "Dê um título para a tarefa.").max(200),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha a data."),
  hora: z.string().regex(/^\d{2}:\d{2}$/, "Escolha a hora."),
  responsavelId: z.uuid().optional(),
})

export async function criarTarefa(input: z.input<typeof tarefaSchema>): Promise<Resultado> {
  const u = await exigirUsuario()
  const parsed = tarefaSchema.safeParse(input)
  if (!parsed.success) return falha(parsed.error.issues[0]?.message ?? "Dados inválidos.")
  const { oportunidadeId, titulo, data, hora, responsavelId } = parsed.data
  if (oportunidadeId && !(await carregarOportunidade(u, oportunidadeId))) return falha("Sem acesso a esse lead.")
  const db = await getDb()
  await db.insert(s.tarefas).values({
    oportunidadeId,
    titulo,
    venceEm: dataHoraCuiaba(data, hora),
    responsavelId: responsavelId ?? u.id,
  })
  refresh()
  return { ok: true }
}

export async function concluirTarefa(id: string, concluida: boolean): Promise<Resultado> {
  const u = await exigirUsuario()
  const db = await getDb()
  const [t] = await db.select().from(s.tarefas).where(eq(s.tarefas.id, id))
  if (!t) return falha("Tarefa não encontrada.")
  if (t.responsavelId !== u.id && u.papel !== "admin" && !(t.oportunidadeId && (await carregarOportunidade(u, t.oportunidadeId))))
    return falha("Sem acesso a essa tarefa.")
  await db.update(s.tarefas).set({ concluidaEm: concluida ? new Date() : null }).where(eq(s.tarefas.id, id))
  refresh()
  return { ok: true }
}

/* ─── Visitas ───────────────────────────────────────────────────────── */

const visitaSchema = z.object({
  oportunidadeId: z.uuid(),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha a data."),
  hora: z.string().regex(/^\d{2}:\d{2}$/, "Escolha a hora."),
  conduzidaPorId: z.uuid({ error: "Escolha quem conduz a visita." }),
  duracaoMin: z.number().int().min(15).max(480).optional(),
  observacoes: z.string().trim().max(1000).optional(),
})

export async function agendarVisita(input: z.input<typeof visitaSchema>): Promise<Resultado> {
  const u = await exigirUsuario()
  const parsed = visitaSchema.safeParse(input)
  if (!parsed.success) return falha(parsed.error.issues[0]?.message ?? "Dados inválidos.")
  const { oportunidadeId, data, hora, conduzidaPorId, duracaoMin, observacoes } = parsed.data
  const op = await carregarOportunidade(u, oportunidadeId)
  if (!op) return falha("Sem acesso a esse lead.")
  const imovelId = op.imovelId
  if (!imovelId) return falha("Defina o imóvel deste card antes de agendar a visita.")
  const quando = dataHoraCuiaba(data, hora)
  if (quando.getTime() < Date.now() - 60 * 60_000) return falha("Escolha uma data e hora futuras.")
  const db = await getDb()
  const [corretor] = await db.select({ nome: s.usuarios.nome }).from(s.usuarios).where(eq(s.usuarios.id, conduzidaPorId))
  await db.transaction(async (tx) => {
    const [visita] = await tx
      .insert(s.visitas)
      .values({ oportunidadeId, imovelId, agendadaPara: quando, duracaoMin: duracaoMin ?? 60, conduzidaPorId, observacoes })
      .returning()
    const [atual] = await tx
      .update(s.oportunidades)
      .set({ corretorId: op.corretorId ?? conduzidaPorId })
      .where(eq(s.oportunidades.id, op.id))
      .returning()
    await agendarConfirmacaoVisita(tx, visita!, atual!, u)
    await tx.insert(s.interacoes).values({
      leadId: op.leadId,
      oportunidadeId,
      tipo: "visita",
      descricao: `Visita agendada para ${new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, dateStyle: "short", timeStyle: "short" }).format(quando)} com ${corretor?.nome ?? "corretor"}.${observacoes ? ` ${observacoes}` : ""}`,
      autorId: u.id,
    })
    const ordem: Etapa[] = ["novo", "primeiro_contato", "qualificado"]
    if (ordem.includes(op.etapa) || op.etapa === "nutricao") {
      await aplicarMudancaEtapa(tx, u, op, "visita_agendada")
    }
  })
  refresh()
  return { ok: true }
}

/* ─── Cadastro de lead (manual) com deduplicação por telefone ───────── */

const novoLeadSchema = z.object({
  nome: z.string().trim().min(2, "Informe o nome."),
  telefone: z.string().trim().min(8, "Informe o telefone."),
  email: z.union([z.email("E-mail inválido."), z.literal("")]).optional(),
  // null = "ainda não sei": o card entra como imóvel a definir
  imovelId: z.uuid().nullable(),
  // o formulário já reconheceu o imóvel na mensagem colada (só rotula a origem da escolha)
  imovelIdentificadoPor: z.enum(["codigo", "texto"]).optional(),
  origem: z.enum(s.origemEnum.enumValues),
  detalheOrigem: z.string().trim().max(200).optional(),
  mensagem: z.string().trim().max(4000).optional(),
  observacao: z.string().trim().max(2000).optional(),
  consentimento: z.boolean(),
})

export type ResultadoNovoLead = Resultado<{ oportunidadeId: string; duplicado: boolean; reativado: boolean }>

export async function criarLead(input: z.input<typeof novoLeadSchema>): Promise<ResultadoNovoLead> {
  const u = await exigirUsuario()
  if (!pode.criarLeads(u)) return falha("Sem permissão para cadastrar leads.")
  const parsed = novoLeadSchema.safeParse(input)
  if (!parsed.success) return falha(parsed.error.issues[0]?.message ?? "Dados inválidos.")
  const d = parsed.data
  const telefone = normalizarTelefone(d.telefone)
  if (!telefone) return falha("Telefone inválido. Use DDD + número.")
  const db = await getDb()

  const resultado = await db.transaction(async (tx) => {
    // O reconhecimento pela mensagem colada acontece no formulário, à vista de quem cadastra.
    // Sem imóvel = "ainda não sei", escolha explícita: o card entra como imóvel a definir.
    const ident = d.imovelId ? { imovelId: d.imovelId, por: d.imovelIdentificadoPor ?? "manual" } : { imovelId: null, por: null }
    const observacao = [d.mensagem ? `Primeira mensagem: “${d.mensagem}”` : null, d.observacao].filter(Boolean).join(" ")
    return registrarEntradaLead(
      tx,
      {
        nome: d.nome,
        telefone,
        email: d.email || null,
        origem: d.origem,
        origemDetalhe: d.detalheOrigem ? { campanha: d.detalheOrigem } : {},
        imovelId: ident.imovelId,
        imovelIdentificadoPor: ident.por,
        observacao: observacao || null,
        consentimento: d.consentimento
          ? { em: new Date(), texto: "Lead autorizou o contato (registrado no cadastro manual).", origem: `Cadastro manual por ${u.nome}` }
          : null,
      },
      u,
    )
  })
  refresh()
  return {
    ok: true,
    data: { oportunidadeId: resultado.oportunidadeId, duplicado: resultado.status !== "novo", reativado: resultado.reativado },
  }
}

/** Define o imóvel de um card que entrou como "imóvel a definir" (ou troca o imóvel). */
export async function definirImovel(oportunidadeId: string, imovelId: string): Promise<Resultado> {
  const u = await exigirUsuario()
  const op = await carregarOportunidade(u, oportunidadeId)
  if (!op) return falha("Sem acesso a esse lead.")
  const db = await getDb()
  const [outro] = await db
    .select({ id: s.oportunidades.id })
    .from(s.oportunidades)
    .where(and(eq(s.oportunidades.leadId, op.leadId), eq(s.oportunidades.imovelId, imovelId)))
  if (outro && outro.id !== op.id) return falha("Essa pessoa já tem um card para este imóvel.")
  const [imovel] = await db.select({ titulo: s.imoveis.titulo }).from(s.imoveis).where(eq(s.imoveis.id, imovelId))
  if (!imovel) return falha("Imóvel não encontrado.")
  await db.transaction(async (tx) => {
    await tx.update(s.oportunidades).set({ imovelId, imovelIdentificadoPor: "manual" }).where(eq(s.oportunidades.id, op.id))
    await tx.insert(s.interacoes).values({
      leadId: op.leadId,
      oportunidadeId: op.id,
      tipo: "sistema",
      descricao: op.imovelId ? `Imóvel do card trocado para ${imovel.titulo}.` : `Imóvel definido: ${imovel.titulo}.`,
      autorId: u.id,
    })
  })
  refresh()
  return { ok: true }
}

/** Abre um novo card para a mesma pessoa, em outro imóvel. */
export async function adicionarInteresse(oportunidadeId: string, imovelId: string): Promise<Resultado<{ id: string }>> {
  const u = await exigirUsuario()
  const op = await carregarOportunidade(u, oportunidadeId)
  if (!op) return falha("Sem acesso a esse lead.")
  const db = await getDb()
  const [jaExiste] = await db
    .select({ id: s.oportunidades.id })
    .from(s.oportunidades)
    .where(and(eq(s.oportunidades.leadId, op.leadId), eq(s.oportunidades.imovelId, imovelId)))
  if (jaExiste) return { ok: true, data: { id: jaExiste.id } }
  const [imovel] = await db.select({ titulo: s.imoveis.titulo }).from(s.imoveis).where(eq(s.imoveis.id, imovelId))
  const nova = await db.transaction(async (tx) => {
    const [n] = await tx
      .insert(s.oportunidades)
      .values({
        leadId: op.leadId,
        imovelId,
        etapa: "qualificado",
        origem: op.origem,
        origemDetalhe: { campanha: "Interesse surgido no atendimento" },
        responsavelId: op.responsavelId ?? (u.papel !== "corretor" ? u.id : null),
        corretorId: op.corretorId,
        temperatura: op.temperatura,
        imovelIdentificadoPor: "manual",
        primeiroContatoEm: new Date(),
      })
      .returning()
    await tx.insert(s.etapasHistorico).values({ oportunidadeId: n!.id, para: "qualificado", porId: u.id })
    await gerarCadencia(tx, n!, "qualificado", new Date(), u)
    await tx.insert(s.interacoes).values({
      leadId: op.leadId,
      oportunidadeId: n!.id,
      tipo: "sistema",
      descricao: `Novo interesse: ${imovel?.titulo}. Card aberto a partir do atendimento.`,
      autorId: u.id,
    })
    return n!
  })
  refresh()
  return { ok: true, data: { id: nova.id } }
}

/* ─── LGPD ──────────────────────────────────────────────────────────── */

export async function anonimizarLead(leadId: string): Promise<Resultado> {
  const u = await exigirUsuario()
  if (!pode.excluir(u)) return falha("Só sócios (Admin) podem anonimizar leads.")
  const db = await getDb()
  const docs = await db.select({ caminho: s.documentos.caminho }).from(s.documentos).where(eq(s.documentos.leadId, leadId))
  await db.transaction(async (tx) => {
    await tx.delete(s.documentos).where(eq(s.documentos.leadId, leadId))
    await tx
      .update(s.leads)
      .set({
        nome: "Lead anonimizado",
        telefone: sql`'anon-' || ${s.leads.id}`,
        email: null,
        motivacao: null,
        permutaDescricao: null,
        anonimizadoEm: new Date(),
      })
      .where(eq(s.leads.id, leadId))
    await tx.update(s.interacoes).set({ descricao: "[conteúdo removido — LGPD]", metadados: null }).where(eq(s.interacoes.leadId, leadId))
    await tx.update(s.oportunidades).set({ origemDetalhe: {} }).where(eq(s.oportunidades.leadId, leadId))
  })
  await Promise.all(docs.map((d) => removerArquivo(d.caminho)))
  redirect("/funil")
}

export async function excluirLead(leadId: string): Promise<Resultado> {
  const u = await exigirUsuario()
  if (!pode.excluir(u)) return falha("Só sócios (Admin) podem excluir leads.")
  const db = await getDb()
  const docs = await db.select({ caminho: s.documentos.caminho }).from(s.documentos).where(eq(s.documentos.leadId, leadId))
  await db.delete(s.leads).where(eq(s.leads.id, leadId))
  await Promise.all(docs.map((d) => removerArquivo(d.caminho)))
  redirect("/funil")
}

/* ─── Imóveis ───────────────────────────────────────────────────────── */

/** Campo opcional que, deixado em branco, apaga o valor salvo (o Drizzle ignora undefined no update). */
const apagavel = <T extends z.ZodType>(campo: T) => campo.optional().transform((v) => v ?? null)
const link = (de: string) => z.url({ protocol: /^https?$/, error: `Link ${de} inválido. Cole o endereço completo da página.` })

const imovelSchema = z.object({
  id: z.uuid().optional(),
  codigo: z.string().trim().min(2, "Informe o código.").max(20),
  titulo: z.string().trim().min(3, "Informe o título."),
  tipo: z.string().trim().min(2),
  condominio: apagavel(z.string().trim()),
  bairro: z.string().trim().min(2, "Informe o bairro."),
  valorAnunciado: z.coerce.number().positive("Informe o valor."),
  areaConstruida: apagavel(z.coerce.number().positive()),
  areaTerreno: apagavel(z.coerce.number().positive()),
  quartos: apagavel(z.coerce.number().int().min(0)),
  suites: apagavel(z.coerce.number().int().min(0)),
  vagas: apagavel(z.coerce.number().int().min(0)),
  caracteristicas: z.array(z.string().trim().min(1)).default([]),
  descricao: apagavel(z.string().trim()),
  tourVirtualUrl: apagavel(link("do tour virtual")),
  videoUrl: apagavel(link("do vídeo")),
  status: z.enum(s.imovelStatusEnum.enumValues),
  proprietarioNome: apagavel(z.string().trim()),
  proprietarioTelefone: apagavel(z.string().trim()),
  comissaoPercentual: apagavel(z.coerce.number().min(0).max(100)),
})

export async function salvarImovel(input: z.input<typeof imovelSchema>): Promise<Resultado<{ id: string }>> {
  const u = await exigirUsuario()
  if (!pode.editarImoveis(u)) return falha("Sem permissão para editar imóveis.")
  const parsed = imovelSchema.safeParse(input)
  if (!parsed.success) return falha(parsed.error.issues[0]?.message ?? "Dados inválidos.")
  const { id, proprietarioNome, proprietarioTelefone, comissaoPercentual, ...dados } = parsed.data
  const db = await getDb()
  try {
    const salvo = await db.transaction(async (tx) => {
      const [im] = id
        ? await tx.update(s.imoveis).set(dados).where(eq(s.imoveis.id, id)).returning()
        : await tx.insert(s.imoveis).values(dados).returning()
      if (pode.verDadosPrivados(u)) {
        const priv = { proprietarioNome, proprietarioTelefone, comissaoPercentual }
        await tx
          .insert(s.imovelPrivado)
          .values({ imovelId: im!.id, ...priv })
          .onConflictDoUpdate({ target: s.imovelPrivado.imovelId, set: priv })
      }
      return im!
    })
    refresh()
    return { ok: true, data: { id: salvo.id } }
  } catch (e) {
    if (String(e).includes("imoveis_codigo_unique")) return falha("Já existe um imóvel com esse código.")
    throw e
  }
}

const TIPOS_FOTO = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"])

export async function enviarFotos(imovelId: string, form: FormData): Promise<Resultado<{ enviadas: number }>> {
  const u = await exigirUsuario()
  if (!pode.editarImoveis(u)) return falha("Sem permissão para editar imóveis.")
  const arquivos = form.getAll("fotos").filter((f): f is File => f instanceof File && f.size > 0)
  if (!arquivos.length) return falha("Escolha ao menos uma foto.")
  for (const f of arquivos) {
    if (!TIPOS_FOTO.has(f.type)) return falha(`"${f.name}" não é uma imagem JPG, PNG, WebP ou AVIF.`)
    if (f.size > 12 * 1024 * 1024) return falha(`"${f.name}" passa de 12 MB.`)
  }
  const db = await getDb()
  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(s.imovelFotos)
    .where(eq(s.imovelFotos.imovelId, imovelId))
  // Armazenamento local nesta fase; no Supabase vira um bucket do Storage.
  const dir = path.join(process.cwd(), "public", "uploads", imovelId)
  await mkdir(dir, { recursive: true })
  const novas = []
  for (const [i, f] of arquivos.entries()) {
    const ext = f.type.split("/")[1]!.replace("jpeg", "jpg")
    const nome = `${randomUUID()}.${ext}`
    await writeFile(path.join(dir, nome), Buffer.from(await f.arrayBuffer()))
    novas.push({ imovelId, url: `/uploads/${imovelId}/${nome}`, ordem: total + i, capa: total === 0 && i === 0 })
  }
  await db.insert(s.imovelFotos).values(novas)
  refresh()
  return { ok: true, data: { enviadas: novas.length } }
}

export async function definirCapa(fotoId: string): Promise<Resultado> {
  const u = await exigirUsuario()
  if (!pode.editarImoveis(u)) return falha("Sem permissão.")
  const db = await getDb()
  const [f] = await db.select().from(s.imovelFotos).where(eq(s.imovelFotos.id, fotoId))
  if (!f) return falha("Foto não encontrada.")
  await db.transaction(async (tx) => {
    await tx.update(s.imovelFotos).set({ capa: false }).where(eq(s.imovelFotos.imovelId, f.imovelId))
    await tx.update(s.imovelFotos).set({ capa: true }).where(eq(s.imovelFotos.id, fotoId))
  })
  refresh()
  return { ok: true }
}

export async function removerFoto(fotoId: string): Promise<Resultado> {
  const u = await exigirUsuario()
  if (!pode.excluir(u)) return falha("Só sócios (Admin) podem excluir fotos.")
  const db = await getDb()
  await db.delete(s.imovelFotos).where(eq(s.imovelFotos.id, fotoId))
  refresh()
  return { ok: true }
}

export async function marcarStatusImovel(id: string, status: (typeof s.imovelStatusEnum.enumValues)[number]): Promise<Resultado> {
  const u = await exigirUsuario()
  if (!pode.editarImoveis(u)) return falha("Sem permissão.")
  const db = await getDb()
  await db.update(s.imoveis).set({ status }).where(inArray(s.imoveis.id, [id]))
  refresh()
  return { ok: true }
}
