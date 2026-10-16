"use server"

import { and, inArray, isNull } from "drizzle-orm"
import { refresh } from "next/cache"
import { z } from "zod"
import { getDb } from "@/db/client"
import * as s from "@/db/schema"
import type { Origem } from "@/db/schema"
import { exigirUsuario, pode } from "@/lib/auth"
import { ORIGENS, type CampoImportacao } from "@/lib/domain"
import { interpretarData } from "@/lib/expediente"
import { normalizarTelefone } from "@/lib/format"
import { acharImovel, detectarImovelNoTexto } from "@/lib/identificacao"
import { falha, type Resultado } from "../acesso"
import { carregarImoveisChave, registrarEntradaLead } from "../dominio"
import { lerPlanilha, LIMITE_LINHAS } from "../planilha"

/*
 * Importação de leads por planilha em três passos: analisar (colunas e sugestão de
 * mapeamento) → simular (o que vai acontecer com cada linha) → importar.
 */

type Campo = CampoImportacao

const SINONIMOS: Record<Campo, string[]> = {
  nome: ["nome", "nome completo", "cliente", "name", "full name", "lead"],
  telefone: ["telefone", "celular", "whatsapp", "fone", "phone", "phone number", "tel", "contato"],
  email: ["email", "e-mail", "e mail", "mail"],
  imovel: ["imovel", "imóvel", "codigo", "código", "empreendimento", "produto", "interesse"],
  origem: ["origem", "fonte", "canal", "source"],
  campanha: ["campanha", "utm_campaign", "campaign", "anuncio", "anúncio"],
  observacao: ["observacao", "observação", "obs", "mensagem", "notas", "comentario", "comentário"],
  data: ["data", "data de entrada", "entrada", "criado em", "created", "created_time", "cadastro"],
}

const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim()
/** Fecha a frase com ponto, para a observa\u00e7\u00e3o da planilha n\u00e3o emendar no texto seguinte. */
const frase = (t: string) => (/[.!?\u2026]$/.test(t) ? t : `${t}.`)

function sugerirMapa(colunas: string[]): Partial<Record<Campo, string>> {
  const mapa: Partial<Record<Campo, string>> = {}
  for (const [campo, nomes] of Object.entries(SINONIMOS) as [Campo, string[]][]) {
    const alvo = colunas.find((c) => nomes.map(norm).includes(norm(c))) ?? colunas.find((c) => nomes.some((n) => norm(c).includes(norm(n))))
    if (alvo && !Object.values(mapa).includes(alvo)) mapa[campo] = alvo
  }
  return mapa
}

// Siglas curtas só como palavra inteira: "ig" não pode casar com "ligação".
const ORIGEM_POR_TEXTO: [RegExp, Origem][] = [
  [/meta|facebook|instagram|\b(fb|ig)\b/, "meta_form"],
  [/site|landing|pagina|\blp\b/, "landing_page"],
  [/whats|zap/, "whatsapp"],
  [/indica/, "indicacao"],
  [/parceir|corretor/, "parceiro"],
  [/investidor/, "investidor"],
]

export type Analise = { colunas: string[]; linhas: Record<string, string>[]; truncada: boolean; mapa: Partial<Record<Campo, string>> }

export async function analisarPlanilha(form: FormData): Promise<Resultado<Analise>> {
  const u = await exigirUsuario()
  if (!pode.criarLeads(u)) return falha("Sem permissão para importar leads.")
  const arquivo = form.get("arquivo")
  if (!(arquivo instanceof File) || arquivo.size === 0) return falha("Escolha uma planilha.")
  try {
    const p = await lerPlanilha(arquivo)
    if (!p.linhas.length) return falha("A planilha não tem linhas abaixo do cabeçalho.")
    return { ok: true, data: { ...p, mapa: sugerirMapa(p.colunas) } }
  } catch (e) {
    return falha(e instanceof Error ? e.message : "Não foi possível ler a planilha.")
  }
}

const importacaoSchema = z.object({
  linhas: z.array(z.record(z.string(), z.string())).min(1).max(LIMITE_LINHAS),
  mapa: z.object({
    nome: z.string(),
    telefone: z.string(),
    email: z.string().optional(),
    imovel: z.string().optional(),
    origem: z.string().optional(),
    campanha: z.string().optional(),
    observacao: z.string().optional(),
    data: z.string().optional(),
  }),
  opcoes: z.object({
    origemPadrao: z.enum(s.origemEnum.enumValues),
    etapa: z.enum(["novo", "primeiro_contato", "nutricao"]),
    duplicados: z.enum(["nova_conversao", "ignorar"]),
    atribuirAMim: z.boolean(),
    consentimento: z.boolean(),
  }),
  simular: z.boolean(),
})

export type LinhaRelatorio = { linha: number; nome: string; telefone: string; status: "novo" | "conversao" | "ignorado" | "invalido"; motivo?: string; imovel?: string | null }
export type Relatorio = { novos: number; conversoes: number; ignorados: number; invalidos: number; linhas: LinhaRelatorio[] }

export async function importarLeads(input: z.input<typeof importacaoSchema>): Promise<Resultado<Relatorio>> {
  const u = await exigirUsuario()
  if (!pode.criarLeads(u)) return falha("Sem permissão para importar leads.")
  const parsed = importacaoSchema.safeParse(input)
  if (!parsed.success) return falha(parsed.error.issues[0]?.message ?? "Dados inválidos.")
  const { linhas, mapa, opcoes, simular } = parsed.data
  // Simular não grava nada; importar exige a declaração de consentimento (LGPD).
  if (!simular && !opcoes.consentimento) return falha("Para importar, confirme que os contatos autorizaram o contato da RD (LGPD).")
  const db = await getDb()
  const valor = (l: Record<string, string>, campo: keyof typeof mapa) => (mapa[campo] ? (l[mapa[campo]!] ?? "").trim() : "")

  const imoveis = await db.transaction((tx) => carregarImoveisChave(tx))
  // Prepara e valida todas as linhas antes de gravar qualquer coisa.
  const vistos = new Set<string>()
  const preparadas = linhas.map((l, i) => {
    const nome = valor(l, "nome")
    const bruto = valor(l, "telefone")
    const telefone = normalizarTelefone(bruto)
    const base = { linha: i + 2, nome, telefone: telefone ?? bruto }
    if (nome.length < 2) return { ...base, status: "invalido" as const, motivo: "Sem nome." }
    if (!telefone) return { ...base, status: "invalido" as const, motivo: "Telefone inválido (use DDD + número)." }
    if (vistos.has(telefone)) return { ...base, status: "ignorado" as const, motivo: "Telefone repetido na planilha." }
    vistos.add(telefone)
    const textoImovel = valor(l, "imovel")
    const exato = acharImovel(textoImovel, imoveis)
    const detectado = exato ? null : detectarImovelNoTexto([textoImovel, valor(l, "observacao"), valor(l, "campanha")], imoveis)
    const im = exato ?? detectado?.imovel ?? null
    const por = exato ? (norm(exato.codigo) === norm(textoImovel) ? ("codigo" as const) : ("texto" as const)) : (detectado?.por ?? null)
    const origemTexto = norm(valor(l, "origem"))
    const origem = (Object.keys(ORIGENS) as Origem[]).find((o) => o === origemTexto) ?? ORIGEM_POR_TEXTO.find(([re]) => re.test(origemTexto))?.[1] ?? opcoes.origemPadrao
    const email = valor(l, "email")
    return {
      ...base,
      status: "ok" as const,
      dados: {
        nome,
        telefone,
        email: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email.toLowerCase() : null,
        imovelId: im?.id ?? null,
        imovelPor: por,
        imovelTitulo: im?.titulo ?? null,
        origem,
        campanha: valor(l, "campanha") || null,
        observacao: valor(l, "observacao") || null,
        entrouEm: interpretarData(valor(l, "data")) ?? undefined,
      },
    }
  })

  const telefones = preparadas.flatMap((p) => (p.status === "ok" ? [p.dados.telefone] : []))
  const existentes = new Set(
    telefones.length
      ? (await db.select({ telefone: s.leads.telefone }).from(s.leads).where(and(inArray(s.leads.telefone, telefones), isNull(s.leads.anonimizadoEm)))).map((r) => r.telefone)
      : [],
  )

  const relatorio: Relatorio = { novos: 0, conversoes: 0, ignorados: 0, invalidos: 0, linhas: [] }
  const registrar = (l: LinhaRelatorio) => {
    relatorio.linhas.push(l)
    if (l.status === "novo") relatorio.novos++
    else if (l.status === "conversao") relatorio.conversoes++
    else if (l.status === "ignorado") relatorio.ignorados++
    else relatorio.invalidos++
  }

  const executar = async (tx?: Parameters<Parameters<typeof db.transaction>[0]>[0]) => {
    for (const p of preparadas) {
      if (p.status !== "ok") {
        registrar({ linha: p.linha, nome: p.nome, telefone: p.telefone, status: p.status, motivo: p.motivo })
        continue
      }
      const jaExiste = existentes.has(p.dados.telefone)
      if (jaExiste && opcoes.duplicados === "ignorar") {
        registrar({ linha: p.linha, nome: p.nome, telefone: p.telefone, status: "ignorado", motivo: "Telefone já está no CRM.", imovel: p.dados.imovelTitulo })
        continue
      }
      if (tx) {
        await registrarEntradaLead(
          tx,
          {
            nome: p.dados.nome,
            telefone: p.dados.telefone,
            email: p.dados.email,
            origem: p.dados.origem,
            origemDetalhe: { fonte: "planilha", ...(p.dados.campanha ? { campanha: p.dados.campanha } : {}) },
            imovelId: p.dados.imovelId,
            imovelIdentificadoPor: p.dados.imovelPor,
            observacao: [p.dados.observacao && frase(p.dados.observacao), "Importado de planilha."].filter(Boolean).join(" "),
            consentimento: { em: new Date(), texto: `Contato importado de planilha; autorização declarada por ${u.nome}.`, origem: "Importação de planilha" },
            entrouEm: p.dados.entrouEm,
            etapaInicial: opcoes.etapa,
            responsavelId: opcoes.atribuirAMim && u.papel !== "corretor" ? u.id : null,
            duplicados: "nova_conversao",
            gerarTarefas: false,
            semAlertaSla: true,
          },
          u,
        )
      }
      registrar({
        linha: p.linha,
        nome: p.nome,
        telefone: p.telefone,
        status: jaExiste ? "conversao" : "novo",
        motivo: jaExiste ? "Telefone já está no CRM: vira nova conversão no card existente." : undefined,
        imovel: p.dados.imovelTitulo,
      })
    }
  }

  if (simular) await executar()
  else {
    await db.transaction((tx) => executar(tx))
    refresh()
  }
  return { ok: true, data: relatorio }
}
