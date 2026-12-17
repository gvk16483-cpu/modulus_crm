import type { Metadata } from "next"
import { LoginForm } from "./login-form"
import { BrandMark } from "@/components/brand/logo"
import { ThemeToggle } from "@/components/app/theme-toggle"
import { MagneticField } from "@/components/effects/magnetic-field"
import { Card, CardContent } from "@/components/ui/card"

export const metadata: Metadata = { title: "Sign in" }

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams
  return (
    <main className="relative flex min-h-svh flex-col items-center justify-center gap-6 overflow-hidden bg-muted p-6 md:p-10">
      <MagneticField className="absolute inset-0 text-foreground" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,var(--muted)_85%)]" />

      <div className="absolute top-4 right-4 z-10 md:top-6 md:right-6">
        <ThemeToggle />
      </div>

      <div className="relative z-10 flex w-full max-w-sm flex-col gap-6 animate-in fade-in slide-in-from-bottom-2 duration-500">
        <div className="flex items-center gap-2 self-center font-medium">
          <div className="flex size-7 items-center justify-center rounded-md bg-zinc-950 ring-1 ring-white/10">
            <BrandMark className="size-4.5" pillar="#fff" />
          </div>
          <span className="text-sm font-semibold tracking-[0.18em]">MODULUS</span>
        </div>
        <Card className="shadow-lg shadow-black/[0.03]">
          <CardContent>
            {error === "no-staff" && (
              <p className="mb-6 rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-500/20 dark:text-amber-300">
                Your login isn&apos;t linked to an active staff profile. Ask the Super Admin to add you.
              </p>
            )}
            <LoginForm next={next ?? "/dashboard"} />
          </CardContent>
        </Card>
        <p className="px-6 text-center text-xs text-muted-foreground">Admissions CRM · Kukatpally campus</p>
      </div>
    </main>
  )
}
