import * as React from "react"
import { cn } from "cn"

/*
 * Input RD (BRAND.md, seção 7): fundo transparente, só a borda inferior 1px
 * (Pedra; foco Champanhe), texto 16px — 16px também evita o zoom do iPhone.
 */
export const campoBase =
  "w-full min-w-0 border-0 border-b border-pedra/60 bg-transparent px-0 text-base font-normal text-ink-1 transition-[border-color] duration-200 outline-none placeholder:text-ink-3/70 hover:border-pedra focus-visible:border-champanhe focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-sla claro:border-[#6c6a66]/60"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        campoBase,
        "h-11 py-2 md:h-10 file:mr-3 file:border-0 file:bg-transparent file:text-sm file:font-semibold file:text-ink-1 [&::-webkit-calendar-picker-indicator]:opacity-60 dark:[&::-webkit-calendar-picker-indicator]:invert",
        className,
      )}
      {...props}
    />
  )
}

export { Input }
