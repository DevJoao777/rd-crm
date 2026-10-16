import "server-only"
import ExcelJS from "exceljs"
import { decodificarTexto, lerCsv } from "@/lib/csv"

/*
 * Leitura e escrita de planilhas (XLSX via ExcelJS; CSV pelo leitor próprio em lib/csv).
 */

export const LIMITE_LINHAS = 5000
export const LIMITE_BYTES_PLANILHA = 8 * 1024 * 1024

export type Planilha = { colunas: string[]; linhas: Record<string, string>[]; truncada: boolean }

const pad = (n: number) => String(n).padStart(2, "0")

/** Datas do Excel chegam como UTC "ingênuo": devolve como texto dd/mm/aaaa hh:mm, sem mudar o horário. */
function textoDaCelula(v: ExcelJS.CellValue): string {
  if (v == null) return ""
  if (v instanceof Date) {
    const base = `${pad(v.getUTCDate())}/${pad(v.getUTCMonth() + 1)}/${v.getUTCFullYear()}`
    return v.getUTCHours() || v.getUTCMinutes() ? `${base} ${pad(v.getUTCHours())}:${pad(v.getUTCMinutes())}` : base
  }
  if (typeof v === "object") {
    if ("text" in v && typeof v.text === "string") return v.text // hyperlink
    if ("richText" in v) return v.richText.map((r) => r.text).join("")
    if ("result" in v) return textoDaCelula(v.result as ExcelJS.CellValue) // fórmula
    return ""
  }
  return String(v)
}

function montar(grade: string[][]): Planilha {
  const [cabecalho = [], ...resto] = grade
  const colunas = cabecalho.map((c, i) => c.trim() || `Coluna ${i + 1}`)
  const linhas = resto.slice(0, LIMITE_LINHAS).map((l) => Object.fromEntries(colunas.map((c, i) => [c, (l[i] ?? "").trim()])))
  return { colunas, linhas, truncada: resto.length > LIMITE_LINHAS }
}

export async function lerPlanilha(arquivo: File): Promise<Planilha> {
  if (arquivo.size > LIMITE_BYTES_PLANILHA) throw new Error("A planilha passa de 8 MB.")
  const nome = arquivo.name.toLowerCase()
  const bytes = new Uint8Array(await arquivo.arrayBuffer())
  if (nome.endsWith(".csv") || nome.endsWith(".txt")) return montar(lerCsv(decodificarTexto(bytes)))
  if (!nome.endsWith(".xlsx")) throw new Error("Envie um arquivo .xlsx ou .csv. Para .xls antigo, salve como .xlsx no Excel.")

  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(bytes.buffer as ArrayBuffer)
  const aba = wb.worksheets.find((w) => w.actualRowCount > 0)
  if (!aba) throw new Error("A planilha está vazia.")
  const grade: string[][] = []
  aba.eachRow({ includeEmpty: false }, (row) => {
    const valores = row.values as ExcelJS.CellValue[] // índice 0 é vazio no ExcelJS
    grade.push(valores.slice(1).map(textoDaCelula))
  })
  return montar(grade)
}

/** Gera um .xlsx com cabeçalho em negrito, colunas com largura ajustada e o cabeçalho congelado. */
export async function gerarXlsx(aba: string, colunas: string[], linhas: (string | number | Date | null | undefined)[][]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  wb.creator = "RD CRM"
  const ws = wb.addWorksheet(aba, { views: [{ state: "frozen", ySplit: 1 }] })
  ws.addRow(colunas)
  ws.getRow(1).font = { bold: true }
  for (const l of linhas) ws.addRow(l.map((v) => (v === undefined ? null : v)))
  ws.columns.forEach((col, i) => {
    const maior = Math.max(colunas[i]!.length, ...linhas.slice(0, 500).map((l) => String(l[i] ?? "").length))
    col.width = Math.min(60, Math.max(10, maior + 2))
  })
  return Buffer.from(await wb.xlsx.writeBuffer())
}
