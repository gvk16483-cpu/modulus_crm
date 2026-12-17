"use client"

import { useActionState } from "react"
import { updatePassword } from "@/lib/actions/auth"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { BrandLockup } from "@/components/brand/logo"

export default function UpdatePasswordPage() {
  const [state, action, pending] = useActionState(updatePassword, null)
  return (
    <main className="grid min-h-svh place-items-center p-6">
      <form action={action} className="grid w-full max-w-sm gap-5">
        <BrandLockup />
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Set a new password</h1>
          <p className="mt-1 text-sm text-muted-foreground">At least 8 characters.</p>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="password">New password</Label>
          <Input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" className="h-11" />
        </div>
        {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
        <Button className="h-11" disabled={pending}>Save and continue</Button>
      </form>
    </main>
  )
}
