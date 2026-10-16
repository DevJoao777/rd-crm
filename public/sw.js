/*
 * Service worker do RD CRM: recebe as notificações push (lead novo, lead fora do
 * expediente, SLA estourado) e abre o lead certo ao tocar na notificação.
 * Não faz cache de páginas: o CRM sempre mostra dados atuais.
 */
self.addEventListener("install", () => self.skipWaiting())
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()))

self.addEventListener("push", (event) => {
  let dados = {}
  try {
    dados = event.data ? event.data.json() : {}
  } catch {
    dados = { titulo: "RD CRM", corpo: event.data ? event.data.text() : "" }
  }
  event.waitUntil(
    self.registration.showNotification(dados.titulo || "RD CRM", {
      body: dados.corpo || "",
      icon: "/icones/rd-app-192.png",
      badge: "/icones/rd-app-192.png",
      tag: dados.tag,
      renotify: Boolean(dados.tag),
      data: { url: dados.url || "/" },
      lang: "pt-BR",
    }),
  )
})

self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  const destino = new URL(event.notification.data?.url || "/", self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((janelas) => {
      for (const janela of janelas) {
        if (new URL(janela.url).origin === self.location.origin && "focus" in janela) {
          janela.navigate(destino)
          return janela.focus()
        }
      }
      return self.clients.openWindow(destino)
    }),
  )
})
