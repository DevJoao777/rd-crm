import type { Metadata } from "next"
import { Suspense } from "react"
import { Logo } from "@/components/rd/logo"
import { FormLogin } from "./form-login"

export const metadata: Metadata = { title: "Entrar" }

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <div className="dark relative grid min-h-dvh bg-bg text-ink-1 lg:grid-cols-[1.1fr_1fr]">
      {/* Fotografia como protagonista: o produto da RD é o imóvel */}
      <div className="relative hidden overflow-hidden lg:block">
        {/* eslint-disable-next-line @next/next/no-img-element -- imagem local */}
        <img src="/fotos/florais-fachada.svg" alt="" className="absolute inset-0 size-full object-cover" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(13_14_16/0.2),rgb(13_14_16/0.85))]" />
        <div className="absolute inset-x-12 bottom-12">
          <p className="t-rotulo mb-4 text-champanhe-fixo">Residência Florais Cuiabá</p>
          <p className="t-display max-w-md text-marfim">
            Quem coloca a pele em jogo não deixa um lead esperando.
          </p>
        </div>
      </div>

      <div className="flex flex-col px-6 pt-[max(2.5rem,env(safe-area-inset-top))] pb-8 sm:px-12">
        <Logo className="h-11 self-start" />
        <div className="my-auto w-full max-w-sm py-12">
          <p className="t-rotulo linha-viga mb-4 text-champanhe">CRM comercial</p>
          <h1 className="t-display mb-4">Bom te ver de volta.</h1>
          <p className="mb-10 t-corpo text-ink-3">Entre com o e-mail da RD para ver seus leads e tarefas do dia.</p>
          <Suspense>
            <FormLogin deParam={props.searchParams.then((s) => (typeof s.de === "string" ? s.de : "/"))} />
          </Suspense>
        </div>
        <p className="t-legenda text-ink-3">RD Empreendimentos · Cuiabá, MT</p>
      </div>
    </div>
  )
}
