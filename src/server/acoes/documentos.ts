"use server"

import { eq } from "drizzle-orm"
import { refresh } from "next/cache"
import { getDb } from "@/db/client"
import * as s from "@/db/schema"
import { exigirUsuario, pode } from "@/lib/auth"
import { CATEGORIAS_DOC_IMOVEL, CATEGORIAS_DOC_LEAD } from "@/lib/domain"
import { falha, podeVerLead, type Resultado } from "../acesso"
import { removerArquivo, salvarArquivo, tipoDoArquivo, LIMITE_BYTES } from "../arquivos"

type Alvo = { tipo: "lead"; id: string; oportunidadeId?: string } | { tipo: "imovel"; id: string }

/** Anexa documentos a um lead ou a um imóvel (vários arquivos de uma vez). */
export async function enviarDocumentos(alvo: Alvo, categoria: string, form: FormData): Promise<Resultado<{ enviados: number }>> {
  const u = await exigirUsuario()
  const categorias = alvo.tipo === "lead" ? CATEGORIAS_DOC_LEAD : CATEGORIAS_DOC_IMOVEL
  if (!(categoria in categorias)) return falha("Categoria inválida.")
  if (alvo.tipo === "lead" && !(await podeVerLead(u, alvo.id))) return falha("Sem acesso a esse lead.")
  if (alvo.tipo === "imovel" && !pode.editarImoveis(u)) return falha("Sem permissão para editar imóveis.")

  const arquivos = form.getAll("arquivos").filter((f): f is File => f instanceof File && f.size > 0)
  if (!arquivos.length) return falha("Escolha ao menos um arquivo.")
  for (const f of arquivos) {
    if (!tipoDoArquivo(f)) return falha(`"${f.name}" não é um tipo aceito (PDF, imagem, Word ou Excel).`)
    if (f.size > LIMITE_BYTES) return falha(`"${f.name}" passa de 25 MB.`)
  }

  const db = await getDb()
  const pasta = alvo.tipo === "lead" ? `leads/${alvo.id}` : `imoveis/${alvo.id}`
  const salvos: string[] = []
  try {
    for (const f of arquivos) {
      const { caminho, mime, tamanho } = await salvarArquivo(f, pasta)
      salvos.push(caminho)
      await db.insert(s.documentos).values({
        leadId: alvo.tipo === "lead" ? alvo.id : null,
        imovelId: alvo.tipo === "imovel" ? alvo.id : null,
        categoria,
        nome: f.name.slice(0, 200),
        caminho,
        mime,
        tamanho,
        enviadoPorId: u.id,
      })
    }
  } catch (e) {
    await Promise.all(salvos.map((c) => removerArquivo(c)))
    return falha(e instanceof Error ? e.message : "Falha ao salvar o arquivo.")
  }
  if (alvo.tipo === "lead") {
    await db.insert(s.interacoes).values({
      leadId: alvo.id,
      oportunidadeId: alvo.oportunidadeId ?? null,
      tipo: "nota",
      descricao: `Documento${arquivos.length > 1 ? "s" : ""} anexado${arquivos.length > 1 ? "s" : ""} (${categorias[categoria as keyof typeof categorias].toLowerCase()}): ${arquivos.map((f) => f.name).join(", ")}.`,
      autorId: u.id,
    })
  }
  refresh()
  return { ok: true, data: { enviados: arquivos.length } }
}

export async function excluirDocumento(id: string): Promise<Resultado> {
  const u = await exigirUsuario()
  if (!pode.excluir(u)) return falha("Só sócios (Admin) excluem documentos.")
  const db = await getDb()
  const [doc] = await db.delete(s.documentos).where(eq(s.documentos.id, id)).returning()
  if (doc) await removerArquivo(doc.caminho)
  refresh()
  return { ok: true }
}
