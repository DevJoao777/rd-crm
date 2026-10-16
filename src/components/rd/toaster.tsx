"use client"

import { Toaster as Sonner } from "sonner"

/* Toasts RD: superfície elevada, fio de champanhe à esquerda, sem ícones coloridos de template. */
export function Toaster() {
  return (
    <Sonner
      position="bottom-center"
      offset={{ bottom: 88 }}
      mobileOffset={{ bottom: 88 }}
      gap={8}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "flex w-[min(100vw-2rem,380px)] items-center gap-3 rounded-lg border border-line bg-surface-3 px-4 py-3 text-sm text-ink-1 shadow-3 border-l-2 border-l-champanhe",
          title: "font-medium",
          description: "text-ink-3 t-legenda",
          actionButton:
            "ml-auto shrink-0 rounded-sm px-2.5 py-1.5 t-secao text-champanhe-ink hover:bg-surface-1",
          error: "border-l-sla",
          success: "border-l-ganho",
        },
      }}
    />
  )
}
