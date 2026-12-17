import { cn } from "@/lib/utils"
import type { Metadata } from "next"
import Link from "next/link"
import { PageHeader } from "@/components/app/page-header"
import { redirect } from "next/navigation"
import { Flag } from "lucide-react"
import { requireStaff, getSupabase, can } from "@/lib/session"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { ResolveFlagButton } from "@/components/app/resolve-flag"
import { InterestBadge } from "@/components/app/interest"
import { fmtDate, stageLabel, timeAgo } from "@/lib/format"
import type { Interest, Stage } from "@/lib/types"

export const metadata: Metadata = { title: "Flags" }

const KIND: Record<string, string> = { no_response: "No response", no_decision: "No decision", manual: "Raised by staff" }

type Row = {
  id: string
  kind: string
  level: string
  reason: string
  raised_at: string
  escalated_at: string | null
  status: string
  resolved_at: string | null
  resolution_note: string | null
  enquiry: { id: string; student_name: string; enquiry_no: string; stage: Stage; interest_level: Interest | null; counselor: { full_name: string } | null } | null
  raiser: { full_name: string } | null
  resolver: { full_name: string } | null
}

export default async function FlagsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams
  const me = await requireStaff()
  if (!can(me, "escalation.manage")) redirect("/dashboard")
  const supabase = await getSupabase()
  const resolved = show === "resolved"
  const { data } = await supabase
    .from("escalations")
    .select("id, kind, level, reason, raised_at, escalated_at, status, resolved_at, resolution_note, enquiry:enquiry_id (id, student_name, enquiry_no, stage, interest_level, counselor:counselor_id (full_name)), raiser:raised_by (full_name), resolver:resolved_by (full_name)")
    .eq("status", resolved ? "resolved" : "open")
    .order(resolved ? "resolved_at" : "raised_at", { ascending: !resolved })
    .limit(200)
  const rows = (data ?? []) as unknown as Row[]

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader
        title={"Flags"}
        description={"Raised automatically every evening at 8 PM: 3 unanswered calls, 2 days without a response, or 7 days without a decision."}
        actions={<div className="flex rounded-lg bg-muted p-1 text-sm">
            <Link href="/flags" className={cn("rounded-md px-3 py-1 transition-all", !resolved ? "bg-background shadow-sm" : "text-muted-foreground")}>Open</Link>
            <Link href="/flags?show=resolved" className={cn("rounded-md px-3 py-1 transition-all", resolved ? "bg-background shadow-sm" : "text-muted-foreground")}>Resolved</Link>
          </div>}
      />

      <Card className="gap-0 py-0">
        {rows.length === 0 && (
          <div className="grid place-items-center gap-2 px-5 py-16 text-center">
            <Flag className="size-6 text-muted-foreground/50" />
            <p className="text-sm font-medium">{resolved ? "Nothing resolved yet." : "No open flags. Everyone is on track."}</p>
          </div>
        )}
        <ul className="divide-y">
          {rows.map((f) => (
            <li key={f.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {f.enquiry && (
                    <Link href={`/enquiries/${f.enquiry.id}`} className="font-medium hover:underline">
                      {f.enquiry.student_name}
                    </Link>
                  )}
                  <span className="font-mono text-xs text-muted-foreground">{f.enquiry?.enquiry_no}</span>
                  <Badge variant={f.kind === "manual" ? "secondary" : "outline"}>{KIND[f.kind] ?? f.kind}</Badge>
                  {f.level === "director" && <Badge className="bg-rose-600 text-white">With Director</Badge>}
                  <InterestBadge level={f.enquiry?.interest_level} />
                </div>
                <p className="text-sm text-muted-foreground">{f.reason}</p>
                <p className="text-xs text-muted-foreground">
                  {stageLabel(f.enquiry?.stage)} · Counselor {f.enquiry?.counselor?.full_name ?? "not assigned"} · Raised {timeAgo(f.raised_at)}
                  {f.raiser ? ` by ${f.raiser.full_name}` : " by the system"}
                </p>
                {resolved && (
                  <p className="text-xs">
                    Resolved {fmtDate(f.resolved_at)} by {f.resolver?.full_name ?? "—"}: {f.resolution_note}
                  </p>
                )}
              </div>
              {!resolved && <ResolveFlagButton id={f.id} kind={f.kind} name={f.enquiry?.student_name ?? ""} />}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
