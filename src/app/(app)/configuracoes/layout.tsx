import { Suspense } from "react"
import { Cabecalho, Pagina } from "@/components/rd/cabecalho"
import { AbasConfiguracoes } from "@/components/rd/abas-configuracoes"
import { exigirUsuario, pode } from "@/lib/auth"

async function Abas() {
  const u = await exigirUsuario()
  return <AbasConfiguracoes admin={pode.verDadosPrivados(u)} />
}

export default function ConfiguracoesLayout({ children }: LayoutProps<"/configuracoes">) {
  return (
    <Pagina>
      <Cabecalho sobretitulo="Sistema" titulo="Configurações" />
      <Suspense fallback={<div className="mt-8 h-24 sm:h-11 sm:border-b sm:border-line" />}>
        <Abas />
      </Suspense>
      <div className="mt-8">{children}</div>
    </Pagina>
  )
}
