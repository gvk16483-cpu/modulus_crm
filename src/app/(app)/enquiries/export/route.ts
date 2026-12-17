import { NextResponse, type NextRequest } from "next/server"
import { getCurrentStaff, getSupabase, can, getReference } from "@/lib/session"
import { applyEnquiryFilters, type EnquiryFilters } from "@/lib/enquiry-filters"
import { stageLabel, todayIST, INTEREST } from "@/lib/format"
import type { EnquiryRow } from "@/lib/types"

// Spreadsheet export: Center Heads, Directors (and the Super Admin) only.
export async function GET(request: NextRequest) {
  const me = await getCurrentStaff()
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 })
  if (!can(me, "data.export")) return NextResponse.json({ error: "Only Center Heads and Directors can export" }, { status: 403 })

  const params = Object.fromEntries(request.nextUrl.searchParams) as EnquiryFilters
  const supabase = await getSupabase()
  const ref = await getReference()
  const { data, error } = await applyEnquiryFilters(supabase.from("enquiry_list").select("*"), params, me).order("created_at", { ascending: false }).limit(20000)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const cols: [string, (e: EnquiryRow) => unknown][] = [
    ["Enquiry no", (e) => e.enquiry_no],
    ["Enquiry date", (e) => e.enquiry_date],
    ["Campus", (e) => e.campus_name],
    ["Student", (e) => e.student_name],
    ["Gender", (e) => e.gender],
    ["Date of birth", (e) => e.dob],
    ["Parent", (e) => e.parent_name],
    ["Mobile 1", (e) => e.mobile1],
    ["Mobile 2", (e) => e.mobile2],
    ["Email", (e) => e.email],
    ["Locality", (e) => e.locality],
    ["Present class", (e) => e.present_class],
    ["Admission class", (e) => e.admission_class],
    ["Board", (e) => ref.label("board", e.board)],
    ["School", (e) => e.school_name],
    ["Course", (e) => e.course_name],
    ["Hostel / day", (e) => e.admission_type],
    ["Channel", (e) => ref.label("channel", e.channel)],
    ["Source", (e) => ref.label("source", e.source)],
    ["Source detail", (e) => e.source_detail],
    ["Stage", (e) => stageLabel(e.stage)],
    ["Interest", (e) => (e.interest_level ? INTEREST[e.interest_level].label : "")],
    ["Counselor", (e) => e.counselor_name],
    ["Telecaller", (e) => e.telecaller_name],
    ["Next follow-up", (e) => e.next_due_date],
    ["Overdue", (e) => (e.is_overdue ? "Yes" : "")],
    ["Unanswered calls in a row", (e) => e.consecutive_no_response],
    ["Do not contact", (e) => (e.do_not_contact ? "Yes" : "")],
    ["Open flags", (e) => e.open_flags],
    ["Form complete", (e) => (e.form_complete ? "Yes" : "No")],
  ]
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = "\uFEFF" + [cols.map((c) => c[0]).join(","), ...((data ?? []) as EnquiryRow[]).map((e) => cols.map(([, f]) => esc(f(e))).join(","))].join("\r\n")

  await supabase.rpc("touch_last_seen")
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="modulus-enquiries-${todayIST()}.csv"`,
      "Cache-Control": "no-store",
    },
  })
}
