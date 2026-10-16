import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

/*
 * Botões RD (BRAND.md, seção 7) — cantos retos, sem sombra, caixa alta com tracking.
 * - primary: contorno 1px Champanhe, texto Marfim; hover preenche Champanhe com texto Grafite.
 *            No modo claro: fundo Grafite, texto Marfim; hover Carvão.
 *            Uma única primária por tela.
 * - secondary: contorno neutro (borda branca 14%) para ações comuns e de toque no CRM.
 * - ghost: texto Névoa com linha inferior Pedra (o "secundário" da marca).
 * - danger: contorno e texto na cor de erro, sem preenchimento.
 * - whatsapp: igual à primária, com o ícone. A marca não permite o verde do WhatsApp.
 * Altura mínima de 44px no toque (mobile), 40px com mouse (md+).
 */
const buttonVariants = cva(
  "group/button relative inline-flex shrink-0 items-center justify-center gap-2.5 font-semibold whitespace-nowrap uppercase select-none outline-none transition-[background-color,border-color,color,transform] duration-200 ease-out focus-visible:outline-1 focus-visible:outline-offset-3 focus-visible:outline-champanhe active:translate-y-px disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        primary:
          "border border-champanhe text-ink-1 tracking-[0.3em] hover:bg-champanhe hover:text-grafite claro:border-grafite claro:bg-grafite claro:text-marfim claro:hover:bg-[#1a1c1f]",
        whatsapp:
          "border border-champanhe text-ink-1 tracking-[0.3em] hover:bg-champanhe hover:text-grafite claro:border-grafite claro:bg-grafite claro:text-marfim claro:hover:bg-[#1a1c1f]",
        secondary: "border border-line-strong text-ink-2 tracking-[0.2em] hover:border-ink-3 hover:text-ink-1",
        default: "border border-line-strong text-ink-2 tracking-[0.2em] hover:border-ink-3 hover:text-ink-1",
        outline: "border border-line-strong text-ink-2 tracking-[0.2em] hover:border-ink-3 hover:text-ink-1",
        ghost:
          "px-1! text-ink-2 tracking-[0.2em] underline decoration-pedra decoration-1 underline-offset-[6px] hover:text-ink-1 hover:decoration-champanhe aria-expanded:text-ink-1",
        danger: "border border-sla text-sla tracking-[0.2em] hover:bg-sla hover:text-marfim",
        destructive: "border border-sla text-sla tracking-[0.2em] hover:bg-sla hover:text-marfim",
        link: "h-auto px-0! normal-case tracking-normal font-normal text-ink-1 underline decoration-champanhe decoration-1 underline-offset-4",
      },
      size: {
        default: "h-11 px-5 text-[0.6875rem] md:h-10",
        sm: "h-10 px-4 text-[0.625rem] md:h-9",
        lg: "h-12 px-7 text-xs",
        icon: "size-11 md:size-10",
        "icon-sm": "size-10 md:size-9",
        "icon-xs": "size-8 [&_svg:not([class*='size-'])]:size-3.5",
        "icon-lg": "size-12",
      },
    },
    compoundVariants: [
      // Botões só com ícone não levam sublinhado nem tracking
      { variant: "ghost", size: ["icon", "icon-sm", "icon-xs", "icon-lg"], className: "px-0! no-underline hover:bg-surface-1" },
    ],
    defaultVariants: {
      variant: "secondary",
      size: "default",
    },
  },
)

function Button({
  className,
  variant = "secondary",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
