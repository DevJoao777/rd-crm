import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

/*
 * Tag / status (BRAND.md, seção 7): texto 11px caixa alta, borda 1px na cor do
 * status, sem fundo preenchido, cantos retos. Cor só quando significa algo.
 */
const badgeVariants = cva(
  "inline-flex h-6 w-fit shrink-0 items-center gap-1.5 border px-2 text-[0.6875rem] font-normal tracking-[0.2em] whitespace-nowrap uppercase [&>svg]:size-3 [&>svg]:shrink-0",
  {
    variants: {
      variant: {
        neutro: "border-line-strong text-ink-2",
        default: "border-line-strong text-ink-2",
        secondary: "border-line text-ink-3",
        outline: "border-line-strong text-ink-2",
        marca: "border-champanhe/60 text-champanhe-ink",
        sla: "border-sla text-sla",
        atencao: "border-atencao/70 text-atencao",
        quente: "border-quente/70 text-quente",
        morna: "border-line-strong text-morna",
        fria: "border-line text-fria",
        visita: "border-visita/50 text-visita",
        ganho: "border-ganho text-ganho",
        perdido: "border-line text-perdido",
        destructive: "border-sla text-sla",
      },
    },
    defaultVariants: { variant: "neutro" },
  },
)

function Badge({
  className,
  variant = "neutro",
  asChild = false,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span"
  return <Comp data-slot="badge" data-variant={variant} className={cn(badgeVariants({ variant }), className)} {...props} />
}

export { Badge, badgeVariants }
