"use client"

import { useActionState, useState } from "react"
import { Eye, EyeOff } from "lucide-react"
import { signIn, sendPasswordReset } from "@/lib/actions/auth"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Magnetic } from "@/components/effects/magnetic"

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(signIn, null)
  const [reset, resetAction, resetPending] = useActionState(sendPasswordReset, null)
  const [show, setShow] = useState(false)
  const [forgot, setForgot] = useState(false)

  if (forgot) {
    return (
      <form action={resetAction} className="flex flex-col gap-6">
        <input type="hidden" name="origin" value={typeof window !== "undefined" ? window.location.origin : ""} />
        <FieldGroup>
          <div className="flex flex-col items-center gap-1 text-center">
            <h1 className="text-2xl font-bold tracking-tight">Reset your password</h1>
            <p className="text-sm text-balance text-muted-foreground">We&apos;ll email you a link to set a new one.</p>
          </div>
          <Field>
            <FieldLabel htmlFor="email">Work email</FieldLabel>
            <Input id="email" name="email" type="email" required autoComplete="email" placeholder="you@modulus.in" />
          </Field>
          {reset?.sent && <FieldDescription className="text-emerald-700 dark:text-emerald-400">Check your inbox for the link.</FieldDescription>}
          {reset?.error && <FieldError>{reset.error}</FieldError>}
          <Field>
            <Button type="submit" disabled={resetPending}>
              {resetPending && <Spinner />} Send reset link
            </Button>
            <FieldDescription className="text-center">
              <button type="button" onClick={() => setForgot(false)} className="underline underline-offset-4">
                Back to sign in
              </button>
            </FieldDescription>
          </Field>
        </FieldGroup>
      </form>
    )
  }

  return (
    <form action={action} className="flex flex-col gap-6">
      <input type="hidden" name="next" value={next} />
      <FieldGroup>
        <div className="flex flex-col items-center gap-1 text-center">
          <h1 className="text-2xl font-bold tracking-tight">Welcome back</h1>
          <p className="text-sm text-balance text-muted-foreground">Sign in with the email your admin set up for you</p>
        </div>
        <Field>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input id="email" name="email" type="email" required autoComplete="email" autoFocus placeholder="you@modulus.in" />
        </Field>
        <Field>
          <div className="flex items-center">
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <button type="button" onClick={() => setForgot(true)} className="ml-auto text-sm underline-offset-4 hover:underline">
              Forgot your password?
            </button>
          </div>
          <div className="relative">
            <Input id="password" name="password" type={show ? "text" : "password"} required autoComplete="current-password" className="pr-9" />
            <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-0 grid w-9 place-items-center text-muted-foreground hover:text-foreground" aria-label={show ? "Hide password" : "Show password"}>
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </Field>
        {state?.error && <FieldError>{state.error}</FieldError>}
        <Field>
          <Magnetic strength={0.12} className="w-full">
            <Button type="submit" disabled={pending} className="w-full">
              {pending && <Spinner />} Sign in
            </Button>
          </Magnetic>
          <FieldDescription className="text-center">Trouble signing in? Ask your Center Head.</FieldDescription>
        </Field>
      </FieldGroup>
    </form>
  )
}
