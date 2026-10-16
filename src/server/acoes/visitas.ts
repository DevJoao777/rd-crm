"use server"

import { and, eq, gt, isNull, ne } from "drizzle-orm"
import { refresh } from "next/cache"
import { z } from "zod"
import { getDb } from "@/db/client"
import * as s from "@/db/schema"
import { exigirUsuario } from "@/lib/auth"
import { OBJECOES, PROXIMOS_PASSOS, TEMPERATURAS, type ProximoPasso } from "@/lib/domain"
import { adicionarDiasUteis, dataHoraCuiaba, TZ } from "@/lib/expediente"
import { carregarVisita, falha, type Resultado } from "../acesso"
import { agendarConfirmacaoVisita, aplicarMudancaEtapa } from "../dominio"

const formatoData = new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
const quandoTexto = (d: Date) => formatoData.format(d).replace(",", "")

/** Quem cuida de cada próximo passo e em quantos dias úteis. */
const PASSO: Record<ProximoPasso, { para: "responsavel" | "corretor"; dias: number; titulo: string }> = {
  enviar_proposta: { para: "corretor", dias: 1, titulo: "Preparar a proposta" },
  segunda_visita: { para: "responsavel", dias: 1, titulo: "Agendar a segunda visita" },
  enviar_material: { para: "responsavel", dias: 1, titulo: "Enviar material complementar" },
  aguardar_retorno: { para: "responsavel", dias: 3, titulo: "Checar o retorno do cliente" },
  nutrir: { para: "responsavel", dias: 15, titulo: "Enviar novidades do portfólio" },
}

const posVisitaSchema = z.object({
  visitaId: z.uuid(),
  compareceu: z.boolean(),
  temperatura: z.enum(s.temperaturaEnum.enumValues).nullable(),
  objecoes: z.array(z.enum(OBJECOES)).max(OBJECOES.length).default([]),
  objecoesDetalhe: z.string().trim().max(2000).optional(),
  proximoPasso: z.enum(Object.keys(PROXIMOS_PASSOS) as [ProximoPasso, ...ProximoPasso[]]).nullable(),
  proximoPassoData: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  feedback: z.string().trim().max(4000).optional(),
})

/** Formulário de pós-visita: temperatura, objeções e próximo passo. Gera as tarefas de follow-up. */
export async function registrarPosVisita(input: z.input<typeof posVisitaSchema>): Promise<Resultado> {
  const u = await exigirUsuario()
  const parsed = posVisitaSchema.safeParse(input)
  if (!parsed.success) return falha(parsed.error.issues[0]?.message ?? "Dados inválidos.")
  const d = parsed.data
  const acesso = await carregarVisita(u, d.visitaId)
  if (!acesso) return falha("Visita não encontrada ou sem acesso.")
  const { visita, op } = acesso
  if (visita.status !== "agendada") return falha("O pós-visita desta visita já foi registrado.")
  if (d.compareceu && !d.temperatura) return falha("Indique a temperatura do lead depois da visita.")
  if (d.compareceu && !d.proximoPasso) return falha("Escolha o próximo passo.")

  const db = await getDb()
  const [imovel] = await db.select({ titulo: s.imoveis.titulo }).from(s.imoveis).where(eq(s.imoveis.id, visita.imovelId))
  const [conduz] = visita.conduzidaPorId
    ? await db.select({ nome: s.usuarios.nome }).from(s.usuarios).where(eq(s.usuarios.id, visita.conduzidaPorId))
    : []
  const agora = new Date()

  await db.transaction(async (tx) => {
    // A tarefa "confirmar a visita" perde o sentido depois dela.
    await tx.delete(s.tarefas).where(and(eq(s.tarefas.visitaId, visita.id), isNull(s.tarefas.concluidaEm)))

    if (!d.compareceu) {
      await tx
        .update(s.visitas)
        .set({ status: "nao_compareceu", feedback: d.feedback || null, registradoPorId: u.id })
        .where(eq(s.visitas.id, visita.id))
      await tx.insert(s.interacoes).values({
        leadId: op.leadId,
        oportunidadeId: op.id,
        tipo: "visita",
        descricao: `O cliente não compareceu à visita de ${quandoTexto(visita.agendadaPara)} (${imovel?.titulo}).${d.feedback ? ` ${d.feedback}` : ""}`,
        metadados: { visitaId: visita.id, compareceu: false },
        autorId: u.id,
      })
      await tx.insert(s.tarefas).values({
        oportunidadeId: op.id,
        titulo: "Remarcar a visita",
        venceEm: adicionarDiasUteis(agora, 0, 17),
        responsavelId: op.responsavelId ?? u.id,
        origem: "visita",
      })
      return
    }

    await tx
      .update(s.visitas)
      .set({
        status: "realizada",
        realizadaEm: agora,
        temperatura: d.temperatura,
        objecoes: d.objecoes,
        objecoesDetalhe: d.objecoesDetalhe || null,
        proximoPasso: d.proximoPasso,
        feedback: d.feedback || null,
        registradoPorId: u.id,
      })
      .where(eq(s.visitas.id, visita.id))
    if (d.temperatura) await tx.update(s.oportunidades).set({ temperatura: d.temperatura }).where(eq(s.oportunidades.id, op.id))

    const passo = d.proximoPasso ? PASSO[d.proximoPasso] : null
    const resumo = [
      `Visita realizada${conduz ? ` com ${conduz.nome}` : ""} (${imovel?.titulo}).`,
      d.temperatura ? `Temperatura: ${TEMPERATURAS[d.temperatura].toLowerCase()}.` : null,
      d.objecoes.length ? `Objeções: ${d.objecoes.join(", ").toLowerCase()}.` : null,
      d.objecoesDetalhe || null,
      d.proximoPasso ? `Próximo passo: ${PROXIMOS_PASSOS[d.proximoPasso].toLowerCase()}.` : null,
      d.feedback || null,
    ]
      .filter(Boolean)
      .join(" ")
    await tx.insert(s.interacoes).values({
      leadId: op.leadId,
      oportunidadeId: op.id,
      tipo: "visita",
      descricao: resumo,
      metadados: { visitaId: visita.id, compareceu: true, objecoes: d.objecoes, proximoPasso: d.proximoPasso },
      autorId: u.id,
    })

    // Etapa: nutrição se esse for o próximo passo; senão "Visita realizada" (gera D+1, D+3 e D+7).
    const antesDaVisita: s.Etapa[] = ["novo", "primeiro_contato", "qualificado", "visita_agendada"]
    let atual: s.Oportunidade = { ...op, temperatura: d.temperatura ?? op.temperatura }
    if (d.proximoPasso === "nutrir") atual = await aplicarMudancaEtapa(tx, u, atual, "nutricao")
    else if (antesDaVisita.includes(op.etapa)) atual = await aplicarMudancaEtapa(tx, u, atual, "visita_realizada")

    // Tarefa do próximo passo combinado (a nutrição já ganha as tarefas da etapa).
    if (passo && d.proximoPasso !== "nutrir") {
      const vence = d.proximoPassoData ? dataHoraCuiaba(d.proximoPassoData, "10:00") : adicionarDiasUteis(agora, passo.dias, 10)
      const responsavelId = passo.para === "corretor" ? (atual.corretorId ?? atual.responsavelId ?? u.id) : (atual.responsavelId ?? u.id)
      await tx.insert(s.tarefas).values({ oportunidadeId: op.id, titulo: passo.titulo, venceEm: vence, responsavelId, origem: "visita", visitaId: null })
    }
  })
  refresh()
  return { ok: true }
}

const remarcarSchema = z.object({
  visitaId: z.uuid(),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha a data."),
  hora: z.string().regex(/^\d{2}:\d{2}$/, "Escolha a hora."),
  conduzidaPorId: z.uuid().optional(),
})

export async function remarcarVisita(input: z.input<typeof remarcarSchema>): Promise<Resultado> {
  const u = await exigirUsuario()
  const parsed = remarcarSchema.safeParse(input)
  if (!parsed.success) return falha(parsed.error.issues[0]?.message ?? "Dados inválidos.")
  const acesso = await carregarVisita(u, parsed.data.visitaId)
  if (!acesso) return falha("Visita não encontrada ou sem acesso.")
  const { visita, op } = acesso
  if (visita.status !== "agendada" && visita.status !== "nao_compareceu") return falha("Só dá para remarcar visitas agendadas.")
  const quando = dataHoraCuiaba(parsed.data.data, parsed.data.hora)
  if (quando.getTime() < Date.now()) return falha("Escolha uma data e hora futuras.")
  const db = await getDb()
  await db.transaction(async (tx) => {
    const [nova] = await tx
      .update(s.visitas)
      .set({ agendadaPara: quando, status: "agendada", conduzidaPorId: parsed.data.conduzidaPorId ?? visita.conduzidaPorId })
      .where(eq(s.visitas.id, visita.id))
      .returning()
    await agendarConfirmacaoVisita(tx, nova!, op, u)
    await tx.insert(s.interacoes).values({
      leadId: op.leadId,
      oportunidadeId: op.id,
      tipo: "visita",
      descricao: `Visita remarcada de ${quandoTexto(visita.agendadaPara)} para ${quandoTexto(quando)}.`,
      metadados: { visitaId: visita.id },
      autorId: u.id,
    })
    if (op.etapa !== "visita_agendada" && ["novo", "primeiro_contato", "qualificado", "visita_realizada", "nutricao"].includes(op.etapa)) {
      await aplicarMudancaEtapa(tx, u, op, "visita_agendada")
    }
  })
  refresh()
  return { ok: true }
}

export async function cancelarVisita(visitaId: string, motivo?: string): Promise<Resultado> {
  const u = await exigirUsuario()
  const acesso = await carregarVisita(u, visitaId)
  if (!acesso) return falha("Visita não encontrada ou sem acesso.")
  const { visita, op } = acesso
  if (visita.status !== "agendada") return falha("Esta visita não está agendada.")
  const db = await getDb()
  await db.transaction(async (tx) => {
    await tx.update(s.visitas).set({ status: "cancelada" }).where(eq(s.visitas.id, visita.id))
    await tx.delete(s.tarefas).where(and(eq(s.tarefas.visitaId, visita.id), isNull(s.tarefas.concluidaEm)))
    await tx.insert(s.interacoes).values({
      leadId: op.leadId,
      oportunidadeId: op.id,
      tipo: "visita",
      descricao: `Visita de ${quandoTexto(visita.agendadaPara)} cancelada.${motivo?.trim() ? ` ${motivo.trim()}` : ""}`,
      metadados: { visitaId: visita.id },
      autorId: u.id,
    })
    // Sem outra visita marcada, o card volta para "Qualificado".
    const [outra] = await tx
      .select({ id: s.visitas.id })
      .from(s.visitas)
      .where(and(eq(s.visitas.oportunidadeId, op.id), eq(s.visitas.status, "agendada"), ne(s.visitas.id, visita.id), gt(s.visitas.agendadaPara, new Date())))
    if (!outra && op.etapa === "visita_agendada") await aplicarMudancaEtapa(tx, u, op, "qualificado")
  })
  refresh()
  return { ok: true }
}
