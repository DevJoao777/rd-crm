import { count } from "drizzle-orm"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import { MODELOS_PADRAO } from "@/lib/mensagens"
import * as s from "./schema"
import type { Etapa } from "./schema"

/*
 * Padrões da Fase 2. Rodam a cada subida e só inserem se a tabela estiver vazia,
 * então valem para bancos novos e para o banco que já estava em uso.
 * Depois de criados, são editados em Configurações (cadências e modelos).
 */

export const CADENCIAS_PADRAO: { etapa: Etapa; diasUteis: number; hora: number; titulo: string; para: "responsavel" | "corretor" }[] = [
  { etapa: "primeiro_contato", diasUteis: 1, hora: 10, titulo: "Retomar contato e qualificar", para: "responsavel" },
  { etapa: "primeiro_contato", diasUteis: 3, hora: 10, titulo: "Segunda tentativa de contato", para: "responsavel" },
  { etapa: "qualificado", diasUteis: 1, hora: 10, titulo: "Propor data de visita", para: "responsavel" },
  { etapa: "visita_realizada", diasUteis: 1, hora: 10, titulo: "Follow-up pós-visita (D+1)", para: "responsavel" },
  { etapa: "visita_realizada", diasUteis: 3, hora: 10, titulo: "Enviar material complementar (D+3)", para: "responsavel" },
  { etapa: "visita_realizada", diasUteis: 7, hora: 10, titulo: "Checar a decisão do cliente (D+7)", para: "corretor" },
  { etapa: "proposta", diasUteis: 2, hora: 11, titulo: "Cobrar retorno da proposta", para: "corretor" },
  { etapa: "negociacao", diasUteis: 3, hora: 11, titulo: "Atualizar o status da negociação", para: "corretor" },
  { etapa: "nutricao", diasUteis: 15, hora: 10, titulo: "Enviar novidades do portfólio", para: "responsavel" },
  { etapa: "nutricao", diasUteis: 30, hora: 10, titulo: "Retomar contato (nutrição)", para: "responsavel" },
]

export async function garantirPadroes(db: PgliteDatabase<typeof s>) {
  const [{ regras }] = await db.select({ regras: count() }).from(s.cadenciaRegras)
  if (regras === 0) {
    await db.insert(s.cadenciaRegras).values(CADENCIAS_PADRAO.map((r, ordem) => ({ ...r, ordem })))
  }

  const [{ modelos }] = await db.select({ modelos: count() }).from(s.modelosMensagem)
  if (modelos === 0) {
    await db.insert(s.modelosMensagem).values(
      MODELOS_PADRAO.map((m, ordem) => ({
        nome: m.nome,
        canal: m.canal,
        etapa: m.etapa as Etapa | null,
        assunto: m.assunto ?? null,
        corpo: m.corpo,
        ordem,
      })),
    )
  }
}
