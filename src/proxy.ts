import { NextResponse, type NextRequest } from "next/server"

// Checagem otimista: sem cookie de sessão, manda para o login. A validação real
// da sessão acontece no servidor (getUsuarioAtual) em cada página e ação.
export function proxy(request: NextRequest) {
  if (!request.cookies.has("rd_sessao")) {
    const url = new URL("/login", request.url)
    if (request.nextUrl.pathname !== "/") url.searchParams.set("de", request.nextUrl.pathname)
    return NextResponse.redirect(url)
  }
  return NextResponse.next()
}

export const config = {
  matcher: ["/((?!login|api/webhooks|api/cron|_next|fotos/|marca/|uploads/|icones/|sw.js|manifest.webmanifest|rd-favicon.svg|favicon.ico).*)"],
}
