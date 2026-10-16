/*
 * CSV no padrão que o Excel brasileiro realmente gera: separador ";" (ou "," / tab),
 * aspas para campos com separador ou quebra de linha, e texto em UTF-8 ou Windows-1252.
 */

/** Decodifica bytes como UTF-8; se não for UTF-8 válido, usa Windows-1252 (Excel no Windows). */
export function decodificarTexto(bytes: Uint8Array): string {
  let texto: string
  try {
    texto = new TextDecoder("utf-8", { fatal: true }).decode(bytes)
  } catch {
    texto = new TextDecoder("windows-1252").decode(bytes)
  }
  return texto.charCodeAt(0) === 0xfeff ? texto.slice(1) : texto
}

function detectarSeparador(primeiraLinha: string): string {
  const contagem = { ";": 0, ",": 0, "\t": 0 } as Record<string, number>
  let entreAspas = false
  for (const c of primeiraLinha) {
    if (c === '"') entreAspas = !entreAspas
    else if (!entreAspas && c in contagem) contagem[c]!++
  }
  const [maisFrequente, vezes] = Object.entries(contagem).sort((a, b) => b[1] - a[1])[0]!
  return vezes > 0 ? maisFrequente : ";"
}

/** Converte o texto em linhas de campos. */
export function lerCsv(texto: string): string[][] {
  const fimPrimeira = texto.search(/\r?\n/)
  const sep = detectarSeparador(fimPrimeira === -1 ? texto : texto.slice(0, fimPrimeira))
  const linhas: string[][] = []
  let campo = ""
  let linha: string[] = []
  let aspas = false
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]!
    if (aspas) {
      if (c === '"') {
        if (texto[i + 1] === '"') {
          campo += '"'
          i++
        } else aspas = false
      } else campo += c
    } else if (c === '"' && campo === "") aspas = true
    else if (c === sep) {
      linha.push(campo)
      campo = ""
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++
      linha.push(campo)
      linhas.push(linha)
      linha = []
      campo = ""
    } else campo += c
  }
  if (campo !== "" || linha.length) {
    linha.push(campo)
    linhas.push(linha)
  }
  return linhas.filter((l) => l.some((v) => v.trim() !== ""))
}

/** Gera CSV para abrir no Excel brasileiro: ";" como separador e BOM para os acentos. */
export function escreverCsv(colunas: string[], linhas: (string | number | null | undefined)[][]): string {
  const celula = (v: string | number | null | undefined) => {
    const t = v == null ? "" : String(v)
    return /[;"\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
  }
  return "\uFEFF" + [colunas, ...linhas].map((l) => l.map(celula).join(";")).join("\r\n") + "\r\n"
}
