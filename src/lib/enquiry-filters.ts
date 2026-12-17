import type { CurrentStaff } from "./types"
import { todayIST } from "./format"

export type EnquiryFilters = {
  q?: string
  stage?: string
  interest?: string
  mine?: string
  unassigned?: string
  telecaller?: string
  counselor?: string
  course?: string
  source?: string
  view?: string
  created?: string
  status?: string
  flagged?: string
  overdue?: string
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function applyEnquiryFilters<Q extends { [k: string]: any }>(query: Q, f: EnquiryFilters, me: CurrentStaff): Q {
  let q = query
  const today = todayIST()
  if (f.status === "closed") q = q.eq("is_closed", true)
  else if (f.status !== "all") q = q.eq("is_closed", false)
  if (f.stage) q = q.eq("stage", f.stage)
  if (f.interest === "none") q = q.is("interest_level", null)
  else if (f.interest) q = q.eq("interest_level", f.interest)
  if (f.mine) q = q.eq("counselor_id", me.id)
  if (f.unassigned) q = q.is("counselor_id", null)
  if (f.telecaller === "me") q = q.eq("telecaller_id", me.id)
  if (f.counselor) q = q.eq("counselor_id", f.counselor)
  if (f.course) q = q.eq("course_code", f.course)
  if (f.source) q = q.eq("source", f.source)
  if (f.created === "today") q = q.eq("enquiry_date", today)
  if (f.view === "visits") q = q.not("expected_visit_date", "is", null).gte("expected_visit_date", today)
  if (f.flagged) q = q.gt("open_flags", 0)
  if (f.overdue) q = q.eq("is_overdue", true)
  if (f.q?.trim()) {
    const term = f.q.trim().replace(/[%,()]/g, " ")
    const digits = term.replace(/\D/g, "")
    const ors = [`student_name.ilike.%${term}%`, `parent_name.ilike.%${term}%`, `enquiry_no.ilike.%${term}%`, `school_name.ilike.%${term}%`]
    if (digits.length >= 4) ors.push(`mobile1_norm.like.%${digits}%`, `mobile2_norm.like.%${digits}%`)
    q = q.or(ors.join(","))
  }
  return q
}
