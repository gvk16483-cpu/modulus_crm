import type { Metadata } from "next"
import { LoginForm } from "./login-form"
import { BrandMark } from "@/components/brand/logo"
import { ProductShowcase } from "./product-showcase"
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

      <div className="relative hidden overflow-hidden bg-[#0b0b0d] lg:flex lg:flex-col">
        <div className="pointer-events-none absolute inset-0 [background-image:radial-gradient(rgba(255,255,255,0.09)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_70%_60%_at_50%_45%,black,transparent)]" />
        <div className="pointer-events-none absolute top-1/2 left-1/2 size-[560px] -translate-x-1/2 -translate-y-[58%] rounded-full border border-white/[0.06]" />
        <div className="pointer-events-none absolute top-1/2 left-1/2 size-[760px] -translate-x-1/2 -translate-y-[58%] rounded-full border border-white/[0.04]" />
        <div className="relative z-10 flex-1">
          <ProductShowcase />
        </div>
        <div className="relative z-10 flex items-end justify-between gap-6 p-12 pt-0 text-white">
          <div className="max-w-sm space-y-2">
            <p className="text-2xl leading-tight font-semibold tracking-tight text-balance">Every enquiry has an owner. Every family, a next step.</p>
            <p className="text-sm text-white/45">Calls, visits, counseling and follow-ups in one place.</p>
          </div>
          <BrandMark className="size-10 shrink-0 opacity-90" pillar="#fff" />
        </div>
      </div>
    </main>
  )
}
