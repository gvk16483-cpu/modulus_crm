import type { Metadata } from "next"
import Link from "next/link"
import { AlertTriangle, Ban, Download, Flag } from "lucide-react"
import { requireStaff, getSupabase, getReference, can } from "@/lib/session"
import { applyEnquiryFilters, type EnquiryFilters } from "@/lib/enquiry-filters"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { PageHeader } from "@/components/app/page-header"
import { InterestBadge } from "@/components/app/interest"
import { EnquiryFiltersBar } from "@/components/app/enquiry-filters-bar"
import { fmtDate, prettyPhone, relativeDay, stageLabel } from "@/lib/format"
import type { EnquiryRow } from "@/lib/types"
import { cn } from "@/lib/utils"

export const metadata: Metadata = { title: "Enquiries" }

const PAGE = 50

export default async function EnquiriesPage({ searchParams }: { searchParams: Promise<EnquiryFilters & { page?: string }> }) {
  const params = await searchParams
  const me = await requireStaff()
  const supabase = await getSupabase()
  const ref = await getReference()
  const page = Math.max(1, Number(params.page ?? 1))

  const { data, count } = await applyEnquiryFilters(supabase.from("enquiry_list").select("*", { count: "exact" }), params, me)
    .order(params.view === "visits" ? "expected_visit_date" : "created_at", { ascending: params.view === "visits" })
    .range((page - 1) * PAGE, page * PAGE - 1)
  const rows = (data ?? []) as EnquiryRow[]

  const { data: counselors } = await supabase.from("staff_roles").select("staff:staff_id (id, full_name)").eq("role_code", "counselor")
  const qs = new URLSearchParams(Object.entries(params).filter(([k, v]) => v && k !== "page") as [string, string][]).toString()

  const title = params.view === "visits" ? "Expected visits" : params.mine ? "My enquiries" : params.unassigned ? "Needs a counselor" : params.telecaller ? "Families I follow up" : "Enquiries"

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader
        title={title}
        description={`${count ?? 0} ${params.status === "closed" ? "closed" : params.status === "all" ? "in total" : "open"}`}
        actions={
          can(me, "data.export") && (
            <Button asChild variant="outline" size="sm">
              <a href={`/enquiries/export?${qs}`}>
                <Download /> Export to sheet
              </a>
            </Button>
          )
        }
      />

      <EnquiryFiltersBar
        courses={ref.courses.map((c) => ({ value: c.code, label: c.name }))}
        sources={(ref.lists.source ?? []).map((s) => ({ value: s.code, label: s.label }))}
        counselors={[...new Map((counselors ?? []).map((c) => { const s = c.staff as unknown as { id: string; full_name: string }; return [s.id, { value: s.id, label: s.full_name }] })).values()]}
      />

      <Card data-spotlight="off" className="gap-0 overflow-hidden py-0">
        {rows.length === 0 ? (
          <div className="grid place-items-center gap-2 px-6 py-20 text-center">
            <p className="text-sm font-medium">No enquiries match.</p>
            <p className="text-sm text-muted-foreground">Try clearing a filter, or search by phone number.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="px-4 py-3 font-medium">Student</th>
                  <th className="hidden px-3 py-3 font-medium md:table-cell">Parent</th>
                  <th className="hidden px-3 py-3 font-medium lg:table-cell">Programme</th>
                  <th className="px-3 py-3 font-medium">Interest</th>
                  <th className="hidden px-3 py-3 font-medium sm:table-cell">Stage</th>
                  <th className="hidden px-3 py-3 font-medium xl:table-cell">Counselor</th>
                  <th className="px-4 py-3 text-right font-medium">{params.view === "visits" ? "Visit" : "Next follow-up"}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((e) => (
                  <tr key={e.id} className="group relative transition-colors hover:bg-muted/40">
                    <td className="px-4 py-3">
                      <Link href={`/enquiries/${e.id}`} className="absolute inset-0" aria-label={`Open ${e.student_name}`} />
                      <div className="flex items-center gap-3">
                        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-[11px] font-semibold text-muted-foreground">{e.student_name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}</span>
                        <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{e.student_name}</span>
                        {e.open_flags > 0 && <Flag className="size-3.5 text-rose-500" />}
                        {e.do_not_contact && <Ban className="size-3.5 text-rose-500" />}
                        {!e.form_complete && !e.is_closed && <span className="hidden rounded bg-muted px-1.5 text-[10px] text-muted-foreground sm:inline">Form incomplete</span>}
                      </div>
                      <div className="font-mono text-[11px] text-muted-foreground">{e.enquiry_no}{e.channel === "website" && " · web"}</div>
                        </div>
                      </div>
                    </td>
                    <td className="hidden px-3 py-3 md:table-cell">
                      <div>{e.parent_name ?? "—"}</div>
                      <div className="text-xs text-muted-foreground tabular">{prettyPhone(e.mobile1)}</div>
                    </td>
                    <td className="hidden px-3 py-3 lg:table-cell">
                      <div>{e.course_name ?? "—"}</div>
                      <div className="text-xs text-muted-foreground">{e.admission_class ? `Class ${e.admission_class}` : ""}{e.admission_type ? ` · ${e.admission_type === "hostel" ? "Hostel" : "Day"}` : ""}</div>
                    </td>
                    <td className="px-3 py-3"><InterestBadge level={e.interest_level} /></td>
                    <td className="hidden px-3 py-3 sm:table-cell"><span className="rounded-md border px-1.5 py-0.5 text-xs text-muted-foreground">{stageLabel(e.stage)}</span></td>
                    <td className="hidden px-3 py-3 xl:table-cell">
                      {e.counselor_name ?? <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400"><AlertTriangle className="size-3.5" /> Unassigned</span>}
                      {e.telecaller_name && <div className="text-xs text-muted-foreground">TC: {e.telecaller_name}</div>}
                    </td>
                    <td className={cn("px-4 py-3 text-right text-xs tabular", e.is_overdue && "font-medium text-rose-600 dark:text-rose-400")}>
                      {params.view === "visits" ? fmtDate(e.expected_visit_date, { weekday: "short", day: "numeric", month: "short" }) : e.is_closed ? <span className="text-muted-foreground">Closed</span> : relativeDay(e.next_due_date)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {(count ?? 0) > PAGE && (
          <div className="flex items-center justify-between border-t px-4 py-3 text-xs text-muted-foreground">
            <span>
              {(page - 1) * PAGE + 1}–{Math.min(page * PAGE, count ?? 0)} of {count}
            </span>
            <div className="flex gap-2">
              {page > 1 && <Button asChild variant="outline" size="sm"><Link href={`/enquiries?${qs}&page=${page - 1}`}>Previous</Link></Button>}
              {page * PAGE < (count ?? 0) && <Button asChild variant="outline" size="sm"><Link href={`/enquiries?${qs}&page=${page + 1}`}>Next</Link></Button>}
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}
