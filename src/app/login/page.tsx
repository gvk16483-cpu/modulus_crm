import type { Metadata } from "next"
import { LoginForm } from "./login-form"
import { BrandMark } from "@/components/brand/logo"
import { AuroraBackdrop } from "./aurora-backdrop"

export const metadata: Metadata = { title: "Sign in" }

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams
  return (
    <main className="grid min-h-svh lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden overflow-hidden bg-[#0d0d0f] text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
        <AuroraBackdrop />
        <div className="relative z-10 flex items-center gap-3">
          <BrandMark className="size-9" pillar="#fff" />
          <span className="text-sm font-semibold tracking-[0.3em] text-[#F5A70B]">MODULUS</span>
        </div>
        <div className="relative z-10 max-w-md">
          <p className="mb-4 text-xs font-medium tracking-[0.25em] text-white/50 uppercase">Admissions · Kukatpally</p>
          <h1 className="text-4xl leading-[1.1] font-semibold tracking-tight text-balance">
            Every enquiry has an owner.
            <br />
            <span className="text-white/55">Every family, a next step.</span>
          </h1>
          <p className="mt-5 text-sm leading-relaxed text-white/55">
            Today&apos;s calls, overdue follow-ups and the full story of every family, the moment you sign in.
          </p>
        </div>
        <p className="relative z-10 text-xs tracking-[0.2em] text-white/35 uppercase">IIT-JEE · NEET · Olympiads · Foundations</p>
      </section>

      <section className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-sm">
          <div className="mb-10 flex items-center gap-3 lg:hidden">
            <div className="grid size-10 place-items-center rounded-xl bg-zinc-950">
              <BrandMark className="size-7" pillar="#fff" />
            </div>
            <span className="text-sm font-semibold tracking-[0.3em] text-brand">MODULUS</span>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight">Sign in</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">Use the email your Super Admin set up for you.</p>
          {error === "no-staff" && (
            <p className="mt-4 rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-500/20 dark:text-amber-300">
              Your login isn&apos;t linked to an active staff profile. Ask the Super Admin to add you.
            </p>
          )}
          <LoginForm next={next ?? "/dashboard"} />
        </div>
      </section>
    </main>
  )
}
