import type { Metadata } from "next"
import { createAdminClient } from "@/lib/supabase/admin"
import { BrandLockup } from "@/components/brand/logo"
import { WebEnquiryForm } from "./web-form"

export const metadata: Metadata = { title: "Admissions enquiry" }
export const dynamic = "force-dynamic"

export default async function EnquirePage({ searchParams }: { searchParams: Promise<{ centre?: string; src?: string }> }) {
  const { centre, src } = await searchParams
  const admin = createAdminClient()
  const [{ data: campuses }, { data: courses }] = await Promise.all([
    admin.from("campuses").select("code, name").eq("is_active", true).eq("accepts_web_enquiries", true).order("sort_order"),
    admin.from("courses").select("id, name").eq("is_active", true).order("sort_order"),
  ])
  return (
    <main className="min-h-svh bg-grid">
      <div className="mx-auto flex max-w-xl flex-col gap-8 px-5 py-10 sm:py-16">
        <BrandLockup />
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight">Admissions 2027–28</h1>
          <p className="text-muted-foreground">Tell us a little about your child. A counselor will call you within one working day.</p>
        </div>
        <WebEnquiryForm campuses={campuses ?? []} courses={courses ?? []} defaultCentre={centre?.toUpperCase()} source={src} />
        <p className="text-center text-xs text-muted-foreground">We only use your number to talk about admissions.</p>
      </div>
    </main>
  )
}
