"use client"

import { ArrowRight, LoaderCircle } from "lucide-react"
import { use, useActionState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { entrar } from "@/server/actions"

export function FormLogin({ deParam }: { deParam: Promise<string> }) {
  const de = use(deParam)
  const [estado, acao, pendente] = useActionState(entrar, null)
  return (
    <form action={acao} className="flex flex-col gap-5">
      <input type="hidden" name="de" value={de} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">E-mail</Label>
        <Input id="email" name="email" type="email" autoComplete="username" required placeholder="nome@empresa.com.br" autoFocus />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="senha">Senha</Label>
        <Input id="senha" name="senha" type="password" autoComplete="current-password" required />
      </div>
      {estado && !estado.ok && (
        <p role="alert" className="border-l-2 border-sla bg-sla-soft px-3 py-2 text-sm text-sla">
          {estado.erro}
        </p>
      )}
      <Button type="submit" variant="primary" size="lg" disabled={pendente} className="mt-2">
        {pendente ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
        Entrar
        {!pendente && <ArrowRight aria-hidden />}
      </Button>
    </form>
  )
}
