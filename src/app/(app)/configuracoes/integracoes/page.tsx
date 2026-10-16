import { Check, X } from "lucide-react"
import type { Metadata } from "next"
import { headers } from "next/headers"
import Link from "next/link"
import { redirect } from "next/navigation"
import { Suspense } from "react"
import { BlocoCodigo, FormMapeamento, ListaMapeamentos, SimuladorLead, TokenWebhook } from "@/components/rd/integracoes"
import { Secao } from "@/components/rd/primitivos"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { exigirUsuario, pode } from "@/lib/auth"
import { dataHora } from "@/lib/format"
import { statusMeta, tokenVerificacaoMeta, tokenWebhook } from "@/server/config"
import { getImoveisParaSelecao, getIntegracoes } from "@/server/queries"

export const metadata: Metadata = { title: "Integrações" }

export default function IntegracoesPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[720px] w-full" />}>
      <Conteudo />
    </Suspense>
  )
}

const STATUS = {
  processado: ["ganho", "Lead criado"],
  conversao: ["marca", "Nova conversão"],
  duplicado: ["neutro", "Repetido"],
  recebido: ["neutro", "Recebido"],
  erro: ["sla", "Erro"],
} as const

async function Conteudo() {
  const u = await exigirUsuario()
  if (!pode.verDadosPrivados(u)) redirect("/configuracoes/notificacoes")
  const h = await headers()
  const base = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}`
  const url = `${base}/api/webhooks/leads`
  const [token, verificacao, { eventos, mapeamentos }, imoveis] = await Promise.all([tokenWebhook(), tokenVerificacaoMeta(), getIntegracoes(), getImoveisParaSelecao()])
  const meta = statusMeta()
  const exemploImovel = imoveis[0]?.codigo ?? "SUP-ITA-14"

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-12">
      <Secao titulo="01 — Endereço de entrada de leads">
        <p className="max-w-[70ch] t-corpo text-ink-3">
          Todo lead que chega por aqui entra em Novo lead, com SLA correndo, deduplicação por telefone e aviso no celular da equipe. O imóvel é reconhecido pelo
          código (ex.: <span className="font-mono text-ink-2">{exemploImovel}</span>), pelo mapeamento da campanha ou pelo nome do imóvel no texto; sem pista, entra
          como &ldquo;imóvel a definir&rdquo;.
        </p>
        <dl className="grid gap-4 md:grid-cols-[180px_minmax(0,1fr)]">
          <dt className="t-secao text-ink-3 md:pt-2">URL</dt>
          <dd>
            <BlocoCodigo texto={url} />
          </dd>
          <dt className="t-secao text-ink-3 md:pt-2">Token</dt>
          <dd>
            <TokenWebhook token={token.valor} doAmbiente={token.doAmbiente} />
          </dd>
        </dl>
      </Secao>

      <Secao titulo="02 — Landing pages, Make e Zapier">
        <p className="max-w-[70ch] t-corpo text-ink-3">
          Envie um POST com JSON. Campos aceitos: <span className="font-mono text-ink-2">nome</span>, <span className="font-mono text-ink-2">telefone</span>,{" "}
          <span className="font-mono text-ink-2">email</span>, <span className="font-mono text-ink-2">imovel</span> (código),{" "}
          <span className="font-mono text-ink-2">mensagem</span>, <span className="font-mono text-ink-2">campanha</span>, <span className="font-mono text-ink-2">pagina</span>, os{" "}
          <span className="font-mono text-ink-2">utm_*</span> e <span className="font-mono text-ink-2">consentimento</span> (true quando a pessoa marcou o aceite da LGPD).
        </p>
        <BlocoCodigo
          multilinha
          texto={`curl -X POST ${url} \\
  -H "Authorization: Bearer <token>" \\
  -H "Content-Type: application/json" \\
  -d '{"nome":"Marcelo Andrade","telefone":"65999990000","imovel":"${exemploImovel}","consentimento":true,"utm_campaign":"lancamento"}'`}
        />
        <p className="t-legenda text-ink-3">
          Formulário HTML direto da landing page também funciona (form-urlencoded, com o token num campo oculto, um campo invisível &ldquo;website&rdquo; contra robôs e
          &ldquo;redirect&rdquo; para a página de obrigado). Prefira enviar pelo servidor da landing page ou pelo Make, para o token não ficar exposto no HTML.
        </p>
      </Secao>

      <Secao titulo="03 — Meta Lead Ads">
        <ul className="flex flex-col gap-2 text-sm">
          {(
            [
              [meta.segredoApp, "META_APP_SECRET", "segredo do app, para validar a assinatura de cada envio"],
              [meta.tokenPagina, "META_PAGE_ACCESS_TOKEN", "token da página, para buscar nome, telefone e respostas do lead"],
            ] as const
          ).map(([ok, nome, desc]) => (
            <li key={nome} className="flex items-start gap-3">
              {ok ? <Check className="mt-0.5 size-4 shrink-0 text-ganho" aria-hidden /> : <X className="mt-0.5 size-4 shrink-0 text-sla" aria-hidden />}
              <span className="text-ink-2">
                <span className="font-mono text-ink-1">{nome}</span> — {desc}. {ok ? "Configurado." : "Falta configurar no .env.local."}
              </span>
            </li>
          ))}
        </ul>
        <ol className="flex max-w-[70ch] list-decimal flex-col gap-1.5 pl-5 t-corpo text-ink-2">
          <li>No Meta for Developers, crie um app do tipo Empresa e adicione o produto Webhooks.</li>
          <li>
            Em Webhooks → Página, assine o campo <span className="font-mono">leadgen</span> com a URL acima e o token de verificação abaixo.
          </li>
          <li>Gere um token de acesso da página com a permissão leads_retrieval e coloque em META_PAGE_ACCESS_TOKEN.</li>
          <li>Copie a chave secreta do app para META_APP_SECRET e reinicie o servidor.</li>
          <li>Teste com a Ferramenta de Teste de Anúncios de Cadastro do Meta; o lead aparece no funil e no registro abaixo.</li>
        </ol>
        <dl className="grid gap-4 md:grid-cols-[180px_minmax(0,1fr)]">
          <dt className="t-secao text-ink-3 md:pt-2">Token de verificação</dt>
          <dd>
            <BlocoCodigo texto={verificacao} />
          </dd>
        </dl>
        <p className="t-legenda text-ink-3">
          Passo a passo completo no README, seção &ldquo;Integrações&rdquo;. Versão da Graph API: {meta.versaoGraph}.
        </p>
      </Secao>

      <Secao titulo="04 — Campanha → imóvel" contagem={mapeamentos.length}>
        <p className="max-w-[70ch] t-corpo text-ink-3">
          Vincule IDs do Meta a um imóvel uma única vez. O mais específico vence: anúncio, depois conjunto, campanha e formulário. É a rede de segurança para
          anúncios sem o código no nome.
        </p>
        <ListaMapeamentos mapeamentos={mapeamentos} />
        <FormMapeamento imoveis={imoveis} />
      </Secao>

      <Secao titulo="05 — Simular um lead">
        <p className="max-w-[70ch] t-corpo text-ink-3">
          Faz um lead percorrer exatamente o caminho do webhook (identificação do imóvel, deduplicação, SLA e aviso no celular), sem precisar do Meta conectado.
        </p>
        <SimuladorLead exemploImovel={exemploImovel} />
      </Secao>

      <Secao titulo="06 — Últimas chegadas" contagem={eventos.length}>
        {eventos.length === 0 ? (
          <p className="t-legenda text-ink-3">Nada recebido ainda.</p>
        ) : (
          <div className="overflow-x-auto border border-line">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-line text-left">
                  {["Quando", "Fonte", "Situação", "Lead"].map((c) => (
                    <th key={c} className="px-3 py-2.5 t-secao font-normal text-champanhe-ink">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {eventos.map((e) => {
                  const [variante, rotulo] = STATUS[e.status as keyof typeof STATUS] ?? (["neutro", e.status] as const)
                  return (
                    <tr key={e.id} className="border-b border-line last:border-b-0">
                      <td className="px-3 py-2.5 t-valor whitespace-nowrap text-ink-2">{dataHora(e.recebidoEm)}</td>
                      <td className="px-3 py-2.5 text-ink-2">{e.fonte}</td>
                      <td className="px-3 py-2.5">
                        <Badge variant={variante}>{rotulo}</Badge>
                        {e.erro && <span className="ml-2 t-legenda text-sla">{e.erro}</span>}
                      </td>
                      <td className="px-3 py-2.5">
                        {e.oportunidadeId ? (
                          <Link href={`/oportunidades/${e.oportunidadeId}`} className="text-ink-1 underline decoration-champanhe underline-offset-4">
                            {e.lead ?? "Abrir"}
                          </Link>
                        ) : (
                          <span className="text-ink-3">—</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Secao>
    </div>
  )
}
