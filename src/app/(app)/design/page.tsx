import type { Metadata } from "next"
import { Cabecalho, Pagina } from "@/components/rd/cabecalho"
import { Vitrine } from "./vitrine"

export const metadata: Metadata = { title: "Design system" }

export default function DesignPage() {
  return (
    <Pagina>
      <Cabecalho
        sobretitulo="Galeria noturna · v1"
        titulo="Design system"
        descricao="Tokens, componentes e estados do RD CRM. Documentação completa em docs/design-system.md."
      />
      <Vitrine />
    </Pagina>
  )
}
