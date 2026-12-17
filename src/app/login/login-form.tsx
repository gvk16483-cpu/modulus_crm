"use client"

import { useActionState, useState } from "react"
import { ArrowRight, Eye, EyeOff } from "lucide-react"
import { signIn, sendPasswordReset } from "@/lib/actions/auth"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(signIn, null)
  const [reset, resetAction, resetPending] = useActionState(sendPasswordReset, null)
  const [show, setShow] = useState(false)
  const [forgot, setForgot] = useState(false)

  if (forgot) {
    return (
      <form action={resetAction} className="mt-8 grid gap-4">
        <input type="hidden" name="origin" value={typeof window !== "undefined" ? window.location.origin : ""} />
        <div className="grid gap-2">
          <Label htmlFor="email">Work email</Label>
          <Input id="email" name="email" type="email" required autoComplete="email" className="h-11" />
        </div>
        {reset?.sent ? (
          <p className="text-sm text-emerald-700 dark:text-emerald-400">Check your inbox for a link to set a new password.</p>
        ) : reset?.error ? (
          <p className="text-sm text-destructive">{reset.error}</p>
        ) : null}
        <Button className="h-11" disabled={resetPending}>
          {resetPending ? <Spinner /> : "Send reset link"}
        </Button>
        <button type="button" onClick={() => setForgot(false)} className="text-sm text-muted-foreground hover:text-foreground">
          Back to sign in
        </button>
      </form>
    )
  }

  return (
    <form action={action} className="mt-8 grid gap-4">
      <input type="hidden" name="next" value={next} />
      <div className="grid gap-2">
        <Label htmlFor="email">Work email</Label>
        <Input id="email" name="email" type="email" required autoComplete="email" autoFocus className="h-11" placeholder="you@modulus.in" />
      </div>
      <div className="grid gap-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="password">Password</Label>
          <button type="button" onClick={() => setForgot(true)} className="text-xs text-muted-foreground hover:text-foreground">
            Forgot?
          </button>
        </div>
        <div className="relative">
          <Input id="password" name="password" type={show ? "text" : "password"} required autoComplete="current-password" className="h-11 pr-10" />
          <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted-foreground hover:text-foreground" aria-label={show ? "Hide password" : "Show password"}>
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </div>
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      <Button className="group h-11" disabled={pending}>
        {pending ? <Spinner /> : <>Sign in <ArrowRight className="transition-transform group-hover:translate-x-0.5" /></>}
      </Button>
    </form>
  )
}
