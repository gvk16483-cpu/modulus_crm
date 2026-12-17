import type { Metadata } from "next"
import { LoginForm } from "./login-form"
import { BrandMark } from "@/components/brand/logo"
import { AuroraBackdrop } from "./aurora-backdrop"
import { ThemeToggle } from "@/components/app/theme-toggle"

export const metadata: Metadata = { title: "Sign in" }

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams
  return (
    <main className="grid min-h-svh lg:grid-cols-2">
      <div className="flex flex-col gap-4 p-6 md:p-10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-medium">
            <div className="flex size-7 items-center justify-center rounded-md bg-zinc-950 ring-1 ring-white/10">
              <BrandMark className="size-4.5" pillar="#fff" />
            </div>
            <span className="text-sm font-semibold tracking-[0.18em]">MODULUS</span>
          </div>
          <ThemeToggle />
        </div>
        <div className="flex flex-1 items-center justify-center">
          <div className="w-full max-w-xs animate-in fade-in slide-in-from-bottom-2 duration-500">
            {error === "no-staff" && (
              <p className="mb-6 rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-500/20 dark:text-amber-300">
                Your login isn&apos;t linked to an active staff profile. Ask the Super Admin to add you.
              </p>
            )}
            <LoginForm next={next ?? "/dashboard"} />
          </div>
        </div>
        <p className="text-center text-xs text-muted-foreground lg:text-left">Modulus · Kukatpally campus</p>
      </div>

      <div className="relative hidden overflow-hidden bg-[#0b0b0d] lg:block">
        <AuroraBackdrop />
        <div className="absolute inset-0 bg-grid opacity-[0.07] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
        <div className="relative z-10 flex h-full flex-col justify-end p-12 text-white">
          <BrandMark className="mb-8 size-14" pillar="#fff" />
          <blockquote className="max-w-md space-y-3">
            <p className="text-3xl leading-tight font-semibold tracking-tight text-balance">Every enquiry has an owner. Every family, a next step.</p>
            <footer className="text-sm text-white/50">Admissions CRM · IIT-JEE · NEET · Olympiads · Foundations</footer>
          </blockquote>
        </div>
      </div>
    </main>
  )
}
