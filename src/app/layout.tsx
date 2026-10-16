import type { Metadata, Viewport } from "next"
import { Cormorant_Garamond, Montserrat } from "next/font/google"
import { Toaster } from "@/components/rd/toaster"
import { TooltipProvider } from "@/components/ui/tooltip"
import "./globals.css"

const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin"],
})

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["500", "600"],
  style: ["normal", "italic"],
})

export const metadata: Metadata = {
  title: { default: "RD CRM", template: "%s · RD CRM" },
  description: "CRM comercial da RD Empreendimentos",
  icons: { icon: "/rd-favicon.svg", apple: "/icones/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "RD CRM", statusBarStyle: "black-translucent" },
}

export const viewport: Viewport = {
  themeColor: "#0d0e10",
  viewportFit: "cover",
}

// Aplica o tema antes da primeira pintura (sem piscar). Preferência salva em
// localStorage: "escuro" | "claro" | "sistema". Padrão: escuro (BRAND.md: Sistema/CRM em modo escuro).
const temaScript = `(function(){try{var t=localStorage.getItem('rd-tema')||'escuro';var d=t==='escuro'||(t==='sistema'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d)}catch(e){}})()`

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" data-scroll-behavior="smooth" className={`dark ${montserrat.variable} ${cormorant.variable} h-full`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: temaScript }} />
      </head>
      <body className="min-h-full">
        <TooltipProvider delayDuration={300}>{children}</TooltipProvider>
        <Toaster />
      </body>
    </html>
  )
}
