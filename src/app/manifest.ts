import type { MetadataRoute } from "next"

/* App instalável (PWA): necessário para notificações push no iPhone (iOS 16.4+). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "RD CRM",
    short_name: "RD CRM",
    description: "CRM comercial da RD Empreendimentos",
    lang: "pt-BR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0D0E10",
    theme_color: "#0D0E10",
    icons: [
      { src: "/icones/rd-app-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icones/rd-app-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icones/rd-app-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Novo lead", url: "/leads/novo", icons: [{ src: "/icones/rd-app-192.png", sizes: "192x192" }] },
      { name: "Agenda", url: "/agenda", icons: [{ src: "/icones/rd-app-192.png", sizes: "192x192" }] },
    ],
  }
}
