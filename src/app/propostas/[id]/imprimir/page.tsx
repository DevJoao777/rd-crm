import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { BotaoImprimir } from "@/components/rd/botao-imprimir"
import { exigirUsuario } from "@/lib/auth"
import { FORMAS_PAGAMENTO, STATUS_PROPOSTA, textoComparacao } from "@/lib/domain"
import { dataLonga, reais } from "@/lib/format"
import { getProposta } from "@/server/queries"

export const metadata: Metadata = { title: "Proposta" }

/*
 * Proposta em formato de documento (BRAND.md, receita "Documento"): fundo branco, A4,
 * margens de 25 mm, logo para fundo claro, títulos Grafite em caixa alta, corpo Texto-claro,
 * rodapé com fio Champanhe-escuro. O PDF sai pela impressão do navegador.
 * Site e telefone da RD ainda não foram fornecidos (BRAND.md, seção 11): ficam como [preencher].
 */
const CSS = `
.doc { background:#fff; color:#4A4845; min-height:100dvh; font-family:var(--font-montserrat), Montserrat, sans-serif; }
.doc-barra { display:flex; gap:12px; justify-content:space-between; align-items:center; padding:16px; background:#0D0E10; }
.doc-barra a { color:#C9C6C0; font-size:11px; letter-spacing:.2em; text-transform:uppercase; }
.doc-folha { width:210mm; min-height:297mm; margin:24px auto; padding:25mm; box-sizing:border-box; background:#fff; border:1px solid #e4e1dc; display:flex; flex-direction:column; font-size:10.5pt; line-height:1.5; }
.doc-topo { display:flex; justify-content:space-between; align-items:flex-start; gap:16px; }
.doc-topo img { width:45mm; height:auto; }
.doc-rotulo { color:#7D6A4C; font-size:8pt; letter-spacing:.45em; text-transform:uppercase; }
.doc-meta { text-align:right; font-size:8.5pt; color:#6C6A66; }
.doc h1 { margin:14mm 0 2mm; color:#0D0E10; font-weight:600; font-size:17pt; letter-spacing:.16em; text-transform:uppercase; line-height:1.25; }
.doc h2 { margin:9mm 0 3mm; padding-bottom:2mm; border-bottom:.5pt solid #d9d5ce; color:#0D0E10; font-weight:600; font-size:8.5pt; letter-spacing:.25em; text-transform:uppercase; }
.doc-sub { color:#6C6A66; }
.doc-valor { font-family:var(--font-cormorant), 'Cormorant Garamond', serif; color:#7D6A4C; font-size:30pt; line-height:1.1; }
.doc-grade { display:grid; grid-template-columns:1fr 1fr; gap:3mm 10mm; }
.doc-grade dt { color:#6C6A66; font-size:8.5pt; }
.doc-grade dd { margin:0; color:#0D0E10; font-weight:500; }
.doc-assinaturas { margin-top:auto; padding-top:22mm; display:grid; grid-template-columns:1fr 1fr; gap:14mm; font-size:8.5pt; color:#6C6A66; }
.doc-assinaturas div { border-top:.5pt solid #0D0E10; padding-top:2mm; }
.doc-rodape { margin-top:12mm; padding-top:2.5mm; border-top:.5pt solid #7D6A4C; display:flex; justify-content:space-between; font-size:8pt; color:#6C6A66; }
@page { size:A4; margin:0; }
@media print {
  .doc-barra { display:none; }
  .doc-folha { margin:0; border:0; }
  html, body { background:#fff !important; }
}
@media screen and (max-width: 840px) {
  .doc-folha { width:auto; min-height:auto; margin:0; padding:24px 16px; border:0; }
  .doc-grade, .doc-assinaturas { grid-template-columns:1fr; }
}
`

export default function ImprimirProposta(props: PageProps<"/propostas/[id]/imprimir">) {
  return (
    <div className="doc">
      <style>{CSS}</style>
      <Suspense fallback={<p className="doc-folha">Carregando a proposta…</p>}>
        {props.params.then(({ id }) => (
          <Documento id={id} />
        ))}
      </Suspense>
    </div>
  )
}

async function Documento({ id }: { id: string }) {
  const u = await exigirUsuario()
  const p = await getProposta(u, id)
  const im = p.imovel
  const saldo = p.entrada || p.valorPermuta ? p.valor - (p.entrada ?? 0) - (p.valorPermuta ?? 0) : null
  const numero = p.id.slice(0, 8).toUpperCase()
  const linhas: [string, string][] = [
    ["Valor anunciado", reais(p.valorAnunciado)],
    ["Diferença", textoComparacao(p.valor, p.valorAnunciado)],
    ...(p.formaPagamento ? [["Forma de pagamento", FORMAS_PAGAMENTO[p.formaPagamento]] as [string, string]] : []),
    ...(p.entrada ? [["Entrada", reais(p.entrada)] as [string, string]] : []),
    ...(p.valorPermuta ? [["Permuta", reais(p.valorPermuta)] as [string, string]] : []),
    ...(saldo != null ? [["Saldo", reais(saldo)] as [string, string]] : []),
    ...(p.validaAte ? [["Válida até", `${p.validaAte.slice(8, 10)}/${p.validaAte.slice(5, 7)}/${p.validaAte.slice(0, 4)}`] as [string, string]] : []),
    ["Situação", STATUS_PROPOSTA[p.status]],
  ]

  return (
    <>
      <nav className="doc-barra" aria-label="Ações">
        <Link href={`/oportunidades/${p.oportunidadeId}`}>← Voltar ao lead</Link>
        <BotaoImprimir />
      </nav>
      <article className="doc-folha">
        <header className="doc-topo">
          {/* eslint-disable-next-line @next/next/no-img-element -- logo vetorial da marca, impresso em 45 mm */}
          <img src="/marca/rd-logo-horizontal-fundo-claro.svg" alt="RD Empreendimentos" />
          <div className="doc-meta">
            <p className="doc-rotulo">Proposta de compra</p>
            <p>Nº {numero}</p>
            <p>{dataLonga(p.criadoEm)}</p>
          </div>
        </header>

        <h1>{im.titulo}</h1>
        <p className="doc-sub">
          {[im.condominio, `${im.bairro}, ${im.cidade}`, `Código ${im.codigo}`].filter(Boolean).join(" · ")}
        </p>

        <h2>Proponente</h2>
        <p style={{ color: "#0D0E10", fontWeight: 500 }}>{p.oportunidade.lead.nome}</p>

        <h2>Valor proposto</h2>
        <p className="doc-valor">{reais(p.valor)}</p>
        {p.valorContraproposta != null && (
          <p>
            Contraproposta do proprietário: <strong style={{ color: "#0D0E10" }}>{reais(p.valorContraproposta)}</strong>
          </p>
        )}
        {p.valorFechado != null && (
          <p>
            Valor fechado: <strong style={{ color: "#0D0E10" }}>{reais(p.valorFechado)}</strong>
          </p>
        )}

        <h2>Condições</h2>
        <dl className="doc-grade">
          {linhas.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        {p.permutaDescricao && <p style={{ marginTop: "4mm" }}>Imóvel ou bem dado em permuta: {p.permutaDescricao}</p>}
        {p.condicoes && <p style={{ marginTop: "4mm", whiteSpace: "pre-line" }}>{p.condicoes}</p>}

        <div className="doc-assinaturas">
          <div>{p.oportunidade.lead.nome} · Proponente</div>
          <div>{p.oportunidade.corretor?.nome ?? p.criadoPor?.nome ?? "Corretor responsável"} · RD Empreendimentos</div>
        </div>

        <footer className="doc-rodape">
          <span>RD Empreendimentos</span>
          <span>[preencher site] · [preencher telefone]</span>
        </footer>
      </article>
    </>
  )
}
