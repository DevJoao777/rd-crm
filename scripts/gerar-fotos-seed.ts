import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"

// Gera ilustrações arquitetônicas provisórias (SVG) para os imóveis de exemplo.
// Substitua pelas fotos reais pelo cadastro do imóvel.

type Paleta = { ceu: [string, string, string]; luz: string; massa: string; massa2: string; chao: string; agua: [string, string]; madeira: string }

const paletas: Record<string, Paleta> = {
  supremo: { ceu: ["#1B2330", "#5B4A4A", "#C98E62"], luz: "#F3C98B", massa: "#E9E4DC", massa2: "#2A2B2E", chao: "#23251F", agua: ["#3F7C8C", "#9CC9CF"], madeira: "#8A5E3B" },
  alphaville: { ceu: ["#0E1A2B", "#2F4A6A", "#8FA9BF"], luz: "#F6D9A6", massa: "#9C968C", massa2: "#1E1F22", chao: "#1A1F1C", agua: ["#244E66", "#6FA3B8"], madeira: "#6E4A30" },
  florais: { ceu: ["#2B2A35", "#8A6A5A", "#E3B57A"], luz: "#FFE0A8", massa: "#F2EFEA", massa2: "#3A3833", chao: "#2C3324", agua: ["#2F6B6A", "#8FC2B8"], madeira: "#9A6A40" },
}

const W = 1600
const H = 1000

const defs = (p: Paleta) => `
<defs>
  <linearGradient id="ceu" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${p.ceu[0]}"/><stop offset=".6" stop-color="${p.ceu[1]}"/><stop offset="1" stop-color="${p.ceu[2]}"/>
  </linearGradient>
  <linearGradient id="agua" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="${p.agua[0]}"/><stop offset="1" stop-color="${p.agua[1]}"/>
  </linearGradient>
  <radialGradient id="brilho" cx=".5" cy=".5" r=".5">
    <stop offset="0" stop-color="${p.luz}" stop-opacity=".55"/><stop offset="1" stop-color="${p.luz}" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="sombra" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/>
  </linearGradient>
</defs>`

const palmeira = (x: number, y: number, s: number, cor: string) => `
<g transform="translate(${x} ${y}) scale(${s})" fill="${cor}">
  <path d="M0 0 C 6 -120, 10 -240, 4 -360 L 14 -360 C 20 -240, 16 -120, 12 0 Z"/>
  <path d="M9 -360 C -60 -380, -120 -350, -160 -300 C -100 -340, -50 -345, 9 -352 Z"/>
  <path d="M9 -360 C 70 -390, 140 -360, 170 -310 C 110 -345, 60 -350, 9 -352 Z"/>
  <path d="M9 -362 C -20 -420, -80 -440, -120 -430 C -70 -420, -30 -400, 9 -358 Z"/>
  <path d="M9 -362 C 40 -420, 100 -440, 140 -425 C 90 -418, 50 -400, 9 -358 Z"/>
</g>`

function fachada(p: Paleta, variante: number) {
  const andares = variante === 0 ? 1 : 2
  const base = 760
  const janelas = (x: number, y: number, w: number, h: number, n: number) =>
    Array.from({ length: n }, (_, i) => {
      const jw = (w - (n + 1) * 14) / n
      return `<rect x="${x + 14 + i * (jw + 14)}" y="${y + 18}" width="${jw}" height="${h - 36}" fill="${p.luz}" opacity="${0.75 + (i % 2) * 0.2}"/>
              <line x1="${x + 14 + i * (jw + 14) + jw / 2}" y1="${y + 18}" x2="${x + 14 + i * (jw + 14) + jw / 2}" y2="${y + h - 18}" stroke="${p.massa2}" stroke-width="3" opacity=".5"/>`
    }).join("")
  const terreo = `<rect x="260" y="${base - 230}" width="1080" height="230" fill="${p.massa2}"/>${janelas(300, base - 220, 700, 210, 5)}
    <rect x="1040" y="${base - 230}" width="300" height="230" fill="${p.madeira}"/>
    ${Array.from({ length: 14 }, (_, i) => `<rect x="${1048 + i * 21}" y="${base - 222}" width="9" height="214" fill="#000" opacity=".18"/>`).join("")}`
  const superior =
    andares === 2
      ? `<rect x="${variante === 2 ? 180 : 420}" y="${base - 470}" width="${variante === 2 ? 1240 : 900}" height="240" fill="${p.massa}"/>
         <rect x="${variante === 2 ? 180 : 420}" y="${base - 470}" width="${variante === 2 ? 1240 : 900}" height="16" fill="#000" opacity=".12"/>
         ${janelas(variante === 2 ? 520 : 640, base - 440, 620, 180, 4)}`
      : `<rect x="220" y="${base - 262}" width="1160" height="34" fill="${p.massa}"/>`
  return `${defs(p)}
  <rect width="${W}" height="${H}" fill="url(#ceu)"/>
  <circle cx="1240" cy="260" r="220" fill="url(#brilho)"/>
  <rect y="${base}" width="${W}" height="${H - base}" fill="${p.chao}"/>
  <ellipse cx="800" cy="${base - 100}" rx="700" ry="260" fill="url(#brilho)" opacity=".5"/>
  ${superior}${terreo}
  <rect x="160" y="${base}" width="1280" height="10" fill="${p.massa}" opacity=".35"/>
  ${palmeira(150, base + 10, 1.25, "#0B0C0B")}${palmeira(1470, base + 10, 1.05, "#0B0C0B")}
  <rect y="${base + 10}" width="${W}" height="${H - base}" fill="url(#sombra)"/>`
}

function living(p: Paleta) {
  return `${defs(p)}
  <rect width="${W}" height="${H}" fill="${p.massa}"/>
  <rect x="120" y="120" width="1000" height="600" fill="url(#ceu)"/>
  ${palmeira(820, 720, 1.1, "#0B0C0B")}
  <g stroke="${p.massa2}" stroke-width="10"><line x1="453" y1="120" x2="453" y2="720"/><line x1="786" y1="120" x2="786" y2="720"/></g>
  <rect x="120" y="110" width="1000" height="14" fill="${p.massa2}"/>
  <rect y="720" width="${W}" height="280" fill="#CFC8BC"/>
  <rect y="720" width="${W}" height="6" fill="#000" opacity=".12"/>
  <rect x="1180" y="0" width="420" height="720" fill="${p.madeira}"/>
  ${Array.from({ length: 18 }, (_, i) => `<rect x="${1188 + i * 23}" y="0" width="10" height="720" fill="#000" opacity=".16"/>`).join("")}
  <rect x="300" y="700" width="760" height="120" rx="14" fill="#3B3A37"/>
  <rect x="300" y="640" width="760" height="80" rx="14" fill="#46443F"/>
  <rect x="440" y="860" width="420" height="40" rx="6" fill="${p.massa2}"/>
  <line x1="1330" y1="0" x2="1330" y2="330" stroke="#1A1A1A" stroke-width="3"/>
  <ellipse cx="1330" cy="350" rx="70" ry="26" fill="${p.luz}"/>
  <circle cx="1330" cy="420" r="160" fill="url(#brilho)"/>`
}

function piscina(p: Paleta) {
  return `${defs(p)}
  <rect width="${W}" height="${H}" fill="url(#ceu)"/>
  <circle cx="300" cy="300" r="260" fill="url(#brilho)"/>
  <rect x="0" y="330" width="980" height="330" fill="${p.massa}"/>
  <rect x="60" y="380" width="840" height="240" fill="${p.luz}" opacity=".85"/>
  ${Array.from({ length: 5 }, (_, i) => `<line x1="${60 + i * 210}" y1="380" x2="${60 + i * 210}" y2="620" stroke="${p.massa2}" stroke-width="6"/>`).join("")}
  <rect x="0" y="312" width="1040" height="26" fill="${p.massa2}"/>
  <rect y="660" width="${W}" height="340" fill="#BDB4A6"/>
  <polygon points="140,720 1540,720 1600,1000 60,1000" fill="url(#agua)"/>
  ${Array.from({ length: 7 }, (_, i) => `<path d="M${220 + i * 190} ${780 + (i % 3) * 60} q 40 -12 80 0 t 80 0" stroke="#fff" stroke-opacity=".35" stroke-width="4" fill="none"/>`).join("")}
  <rect x="140" y="708" width="1400" height="14" fill="#E9E4DC"/>
  ${palmeira(1300, 700, 1.3, "#0B0C0B")}${palmeira(1480, 700, 0.9, "#0B0C0B")}`
}

function suite(p: Paleta) {
  return `${defs(p)}
  <rect width="${W}" height="${H}" fill="#E7E1D8"/>
  <rect x="980" y="140" width="520" height="560" fill="url(#ceu)"/>
  <line x1="1240" y1="140" x2="1240" y2="700" stroke="${p.massa2}" stroke-width="8"/>
  <rect x="200" y="260" width="680" height="380" fill="${p.madeira}"/>
  ${Array.from({ length: 10 }, (_, i) => `<rect x="${200 + i * 68}" y="260" width="4" height="380" fill="#000" opacity=".2"/>`).join("")}
  <rect y="760" width="${W}" height="240" fill="#B9AE9E"/>
  <rect x="160" y="560" width="760" height="250" rx="10" fill="#F4F1EC"/>
  <rect x="160" y="640" width="760" height="170" rx="10" fill="#D9D2C6"/>
  <rect x="220" y="520" width="200" height="80" rx="16" fill="#FBFAF7"/>
  <rect x="660" y="520" width="200" height="80" rx="16" fill="#FBFAF7"/>
  <rect x="40" y="620" width="110" height="140" fill="${p.massa2}"/>
  <ellipse cx="95" cy="560" rx="46" ry="20" fill="${p.luz}"/><circle cx="95" cy="580" r="120" fill="url(#brilho)"/>`
}

const out = path.join(process.cwd(), "public", "fotos")
mkdirSync(out, { recursive: true })
const slugs = ["supremo", "alphaville", "florais"] as const
slugs.forEach((slug, v) => {
  const p = paletas[slug]!
  const cenas = { fachada: fachada(p, v), living: living(p), piscina: piscina(p), suite: suite(p) }
  for (const [nome, corpo] of Object.entries(cenas)) {
    writeFileSync(path.join(out, `${slug}-${nome}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">${corpo}</svg>`)
  }
})
console.log("ok:", out)
