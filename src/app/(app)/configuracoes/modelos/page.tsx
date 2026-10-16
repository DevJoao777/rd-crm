import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Suspense } from "react"
import { EditorModelos } from "@/components/rd/editor-modelos"
import { Skeleton } from "@/components/ui/skeleton"
import { exigirUsuario, pode } from "@/lib/auth"
import { reais } from "@/lib/format"
import { getImoveis, getModelos } from "@/server/queries"

export const metadata: Metadata = { title: "Modelos de mensagem" }

export default function ModelosPage() {
  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-[70ch] t-corpo text-ink-3">
        Textos prontos para WhatsApp e e-mail. Na ficha do lead, o botão do WhatsApp usa o modelo da etapa do card; a seta ao lado mostra os outros. As variáveis
        entre chaves são trocadas pelos dados do lead, do imóvel e da visita.
      </p>
      <Suspense fallback={<Skeleton className="h-[480px] w-full" />}>
        <Conteudo />
      </Suspense>
    </div>
  )
}

async function Conteudo() {
  const u = await exigirUsuario()
  if (!pode.verDadosPrivados(u)) redirect("/configuracoes/notificacoes")
  const [modelos, imoveis] = await Promise.all([getModelos(), getImoveis()])
  const im = imoveis[0]
  const exemplo = {
    primeiro_nome: "Marcelo",
    nome: "Marcelo Andrade",
    imovel: im?.titulo ?? "Casa Supremo Itália",
    condominio: im?.condominio ?? "Supremo Itália",
    bairro: im?.bairro ?? "Jardim Itália",
    codigo: im?.codigo ?? "SUP-ITA-14",
    valor: im ? reais(im.valor) : "R$ 2.800.000",
    link_tour: "https://tour.exemplo/rd",
    link_video: "https://video.exemplo/rd",
    data_visita: "sábado, 17 de outubro",
    hora_visita: "10:00",
    seu_nome: u.nome.split(" ")[0],
  }
  return <EditorModelos modelos={modelos} exemplo={exemplo} />
}
