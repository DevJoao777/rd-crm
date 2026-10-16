import "server-only"
import { randomUUID } from "node:crypto"
import { mkdir, readFile, rm, writeFile } from "node:fs/promises"
import path from "node:path"

/*
 * Armazenamento privado de arquivos (documentos de leads e imóveis).
 * Local: .data/arquivos/<pasta>/<uuid>.<ext>, fora de public/, servido só pela rota
 * autenticada /api/arquivos/[id]. No Supabase, vira um bucket privado do Storage.
 */

// Os turbopackIgnore deste arquivo: é pasta de dados do servidor, não código. Sem eles,
// o build rastreia o projeto inteiro (inclusive public/) como dependência da rota.
const RAIZ = process.env.ARQUIVOS_DIR ?? path.join(/*turbopackIgnore: true*/ process.cwd(), ".data", "arquivos")

export const LIMITE_BYTES = 25 * 1024 * 1024

const TIPOS: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
}
const POR_EXTENSAO: Record<string, string> = Object.fromEntries(Object.entries(TIPOS).map(([mime, ext]) => [ext, mime]))
POR_EXTENSAO.jpeg = "image/jpeg"

export const ACEITOS = Object.keys(TIPOS).join(",") + ",.heic,.heif"

/** Descobre o tipo pelo mime informado ou, se vier vazio (comum com HEIC no Windows), pela extensão. */
export function tipoDoArquivo(f: File): { mime: string; ext: string } | null {
  if (TIPOS[f.type]) return { mime: f.type, ext: TIPOS[f.type]! }
  const ext = f.name.split(".").pop()?.toLowerCase() ?? ""
  const mime = POR_EXTENSAO[ext]
  return mime ? { mime, ext: TIPOS[mime]! } : null
}

export async function salvarArquivo(f: File, pasta: string): Promise<{ caminho: string; mime: string; tamanho: number }> {
  const tipo = tipoDoArquivo(f)
  if (!tipo) throw new Error(`"${f.name}" não é um tipo aceito (PDF, imagem, Word ou Excel).`)
  if (f.size > LIMITE_BYTES) throw new Error(`"${f.name}" passa de 25 MB.`)
  const relativo = path.posix.join(pasta, `${randomUUID()}.${tipo.ext}`)
  const destino = path.join(/*turbopackIgnore: true*/ RAIZ, relativo)
  await mkdir(path.dirname(destino), { recursive: true })
  await writeFile(destino, Buffer.from(await f.arrayBuffer()))
  return { caminho: relativo, mime: tipo.mime, tamanho: f.size }
}

function absoluto(relativo: string) {
  const alvo = path.resolve(/*turbopackIgnore: true*/ RAIZ, relativo)
  if (!alvo.startsWith(path.resolve(/*turbopackIgnore: true*/ RAIZ) + path.sep)) throw new Error("Caminho inválido.")
  return alvo
}

export async function lerArquivo(relativo: string): Promise<Buffer> {
  return readFile(absoluto(relativo))
}

export async function removerArquivo(relativo: string) {
  await rm(absoluto(relativo), { force: true })
}
