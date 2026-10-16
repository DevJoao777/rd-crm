/*
 * Gera os ícones do app (PWA) a partir do avatar oficial da marca, sem dependências:
 * decodifica o PNG, reduz por média de área e codifica de novo.
 * Rodar: npm run icones
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import zlib from "node:zlib"

type Imagem = { largura: number; altura: number; rgba: Uint8Array }

function decodificar(png: Buffer): Imagem {
  let pos = 8
  let largura = 0
  let altura = 0
  let tipoCor = 0
  const idat: Buffer[] = []
  while (pos < png.length) {
    const tamanho = png.readUInt32BE(pos)
    const tipo = png.toString("ascii", pos + 4, pos + 8)
    const dados = png.subarray(pos + 8, pos + 8 + tamanho)
    if (tipo === "IHDR") {
      largura = dados.readUInt32BE(0)
      altura = dados.readUInt32BE(4)
      if (dados[8] !== 8 || dados[12] !== 0) throw new Error("Só PNG de 8 bits sem entrelaçamento.")
      tipoCor = dados[9]!
    } else if (tipo === "IDAT") idat.push(dados)
    pos += 12 + tamanho
  }
  const canais = tipoCor === 6 ? 4 : tipoCor === 2 ? 3 : 0
  if (!canais) throw new Error(`Tipo de cor ${tipoCor} não suportado.`)
  const cru = zlib.inflateSync(Buffer.concat(idat))
  const linha = largura * canais
  const pixels = new Uint8Array(altura * linha)
  for (let y = 0; y < altura; y++) {
    const filtro = cru[y * (linha + 1)]!
    for (let x = 0; x < linha; x++) {
      const bruto = cru[y * (linha + 1) + 1 + x]!
      const a = x >= canais ? pixels[y * linha + x - canais]! : 0
      const b = y > 0 ? pixels[(y - 1) * linha + x]! : 0
      const c = x >= canais && y > 0 ? pixels[(y - 1) * linha + x - canais]! : 0
      const p = a + b - c
      const pa = Math.abs(p - a)
      const pb = Math.abs(p - b)
      const pc = Math.abs(p - c)
      const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      const pred = [0, a, b, (a + b) >> 1, paeth][filtro]!
      pixels[y * linha + x] = (bruto + pred) & 0xff
    }
  }
  const rgba = new Uint8Array(largura * altura * 4)
  for (let i = 0; i < largura * altura; i++) {
    rgba[i * 4] = pixels[i * canais]!
    rgba[i * 4 + 1] = pixels[i * canais + 1]!
    rgba[i * 4 + 2] = pixels[i * canais + 2]!
    rgba[i * 4 + 3] = canais === 4 ? pixels[i * canais + 3]! : 255
  }
  return { largura, altura, rgba }
}

function reduzir(img: Imagem, lado: number): Imagem {
  const rgba = new Uint8Array(lado * lado * 4)
  const fx = img.largura / lado
  const fy = img.altura / lado
  for (let y = 0; y < lado; y++) {
    for (let x = 0; x < lado; x++) {
      const soma = [0, 0, 0, 0]
      let n = 0
      for (let sy = Math.floor(y * fy); sy < Math.floor((y + 1) * fy); sy++) {
        for (let sx = Math.floor(x * fx); sx < Math.floor((x + 1) * fx); sx++) {
          const i = (sy * img.largura + sx) * 4
          for (let k = 0; k < 4; k++) soma[k]! += img.rgba[i + k]!
          n++
        }
      }
      for (let k = 0; k < 4; k++) rgba[(y * lado + x) * 4 + k] = Math.round(soma[k]! / n)
    }
  }
  return { largura: lado, altura: lado, rgba }
}

function codificar(img: Imagem): Buffer {
  const pedaco = (tipo: string, dados: Buffer) => {
    const t = Buffer.from(tipo, "ascii")
    const tam = Buffer.alloc(4)
    tam.writeUInt32BE(dados.length)
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(zlib.crc32(Buffer.concat([t, dados])) >>> 0)
    return Buffer.concat([tam, t, dados, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(img.largura, 0)
  ihdr.writeUInt32BE(img.altura, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const linhas = Buffer.alloc(img.altura * (img.largura * 4 + 1))
  for (let y = 0; y < img.altura; y++) {
    linhas[y * (img.largura * 4 + 1)] = 0
    Buffer.from(img.rgba.subarray(y * img.largura * 4, (y + 1) * img.largura * 4)).copy(linhas, y * (img.largura * 4 + 1) + 1)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pedaco("IHDR", ihdr),
    pedaco("IDAT", zlib.deflateSync(linhas, { level: 9 })),
    pedaco("IEND", Buffer.alloc(0)),
  ])
}

const origem = path.join(process.cwd(), "..", "Identidade visual", "logos", "png", "rd-avatar-redes-sociais.png")
const destino = path.join(process.cwd(), "public", "icones")
mkdirSync(destino, { recursive: true })
const avatar = decodificar(readFileSync(origem))
for (const lado of [512, 192, 180]) {
  const nome = lado === 180 ? "apple-touch-icon.png" : `rd-app-${lado}.png`
  writeFileSync(path.join(destino, nome), codificar(reduzir(avatar, lado)))
  console.log("ok:", nome)
}
