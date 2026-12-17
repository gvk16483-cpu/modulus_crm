"use server"

import { revalidatePath } from "next/cache"
import { getSupabase, getCurrentStaff } from "@/lib/session"
import { createAdminClient } from "@/lib/supabase/admin"

export type ActionResult<T = unknown> = { ok: true; data: T } | { ok: false; error: string }

function clean(message: string) {
  return message.replace(/^.*?:\s(?=[A-Z])/, "")
}

async function rpc<T = unknown>(fn: string, args: Record<string, unknown>, paths: string[] = []): Promise<ActionResult<T>> {
  const supabase = await getSupabase()
  const { data, error } = await supabase.rpc(fn, args)
  if (error) return { ok: false, error: clean(error.message) }
  for (const p of ["/dashboard", "/tasks", "/enquiries", ...paths]) revalidatePath(p, "layout")
  return { ok: true, data: data as T }
}

export async function createEnquiry(p: Record<string, unknown>) {
  return rpc<{ id: string; enquiry_no: string }>("create_enquiry", { p })
}
export async function updateEnquiry(id: string, p: Record<string, unknown>) {
  return rpc("update_enquiry", { p_id: id, p })
}
export async function findDuplicates(mobile1: string, mobile2?: string, exclude?: string) {
  const supabase = await getSupabase()
  const { data, error } = await supabase.rpc("find_duplicate_enquiries", { p_mobile1: mobile1, p_mobile2: mobile2 || null, p_exclude: exclude || null })
  if (error) return []
  return data as { id: string; enquiry_no: string; student_name: string; parent_name: string | null; stage: string; campus_code: string; matched_on: string }[]
}
export async function logFollowUp(p: Record<string, unknown>) {
  return rpc<string>("log_follow_up", { p })
}
export async function logCounseling(p: Record<string, unknown>) {
  return rpc<string>("log_counseling", { p })
}
export async function recordVisit(enquiryId: string, notes: string, visitors: string) {
  return rpc("record_visit", { p_enquiry: enquiryId, p_notes: notes || null, p_visitors: visitors || null })
}
export async function assignCounselor(enquiryId: string, counselorId: string, reason?: string) {
  return rpc("assign_counselor", { p_enquiry: enquiryId, p_counselor: counselorId, p_reason: reason || null })
}
export async function setFollowupOwner(enquiryId: string, telecallerId: string | null, reason?: string) {
  return rpc("set_followup_owner", { p_enquiry: enquiryId, p_telecaller: telecallerId, p_reason: reason || null })
}
export async function closeEnquiry(p: Record<string, unknown>) {
  return rpc("close_enquiry", { p })
}
export async function reopenEnquiry(enquiryId: string, remarks: string, nextDate: string) {
  return rpc("reopen_enquiry", { p_enquiry: enquiryId, p_remarks: remarks, p_next_date: nextDate })
}
export async function setDoNotContact(enquiryId: string, on: boolean, reason: string, nextDate?: string) {
  return rpc("set_do_not_contact", { p_enquiry: enquiryId, p_on: on, p_reason: reason, p_next_date: nextDate || null })
}
export async function setStage(enquiryId: string, stage: string, remarks: string) {
  return rpc("set_stage", { p_enquiry: enquiryId, p_stage: stage, p_remarks: remarks })
}
export async function addNote(enquiryId: string, body: string, kind = "note", correctsType?: string, correctsId?: string) {
  return rpc("add_note", { p_enquiry: enquiryId, p_body: body, p_kind: kind, p_corrects_type: correctsType || null, p_corrects_id: correctsId || null })
}
export async function addConcern(enquiryId: string, category: string, description: string) {
  return rpc("add_concern", { p_enquiry: enquiryId, p_category: category, p_description: description })
}
export async function addressConcern(concernId: string, note: string) {
  return rpc("address_concern", { p_concern: concernId, p_note: note })
}
export async function createTask(p: Record<string, unknown>) {
  return rpc<string>("create_task", { p })
}
export async function completeTask(taskId: string, note?: string) {
  return rpc("complete_task", { p_task: taskId, p_note: note || null })
}
export async function rescheduleTask(taskId: string, date: string, time: string | null, reason: string) {
  return rpc("reschedule_task", { p_task: taskId, p_date: date, p_time: time || null, p_reason: reason })
}
export async function reassignTask(taskId: string, to: string, reason: string) {
  return rpc("reassign_task", { p_task: taskId, p_to: to, p_reason: reason })
}
export async function cancelTask(taskId: string, reason: string) {
  return rpc("cancel_task", { p_task: taskId, p_reason: reason })
}
export async function requestCounselorCallback(enquiryId: string, date: string, time: string | null, note: string, type: "counseling" | "callback") {
  return rpc("request_counselor_callback", { p_enquiry: enquiryId, p_date: date, p_time: time || null, p_note: note, p_task_type: type })
}
export async function flagEnquiry(enquiryId: string, reason: string) {
  return rpc("flag_enquiry", { p_enquiry: enquiryId, p_reason: reason }, ["/flags"])
}
export async function resolveEscalation(id: string, note: string, newDecisionDate?: string) {
  return rpc("resolve_escalation", { p_id: id, p_note: note, p_new_decision_date: newDecisionDate || null }, ["/flags"])
}
export async function markNotificationsRead(ids?: string[]) {
  const supabase = await getSupabase()
  await supabase.rpc("mark_notifications_read", { p_ids: ids ?? null })
  return { ok: true as const, data: null }
}
export async function touchLastSeen() {
  const supabase = await getSupabase()
  await supabase.rpc("touch_last_seen")
}

// ---------------------------------------------------------------- staff admin
export async function createStaff(input: { full_name: string; email: string; phone?: string; designation?: string; password: string; roles: { role_code: string; campus_id: string | null }[] }): Promise<ActionResult<string>> {
  const me = await getCurrentStaff()
  if (!me || !me.roleCodes.includes("super_admin")) return { ok: false, error: "Only the Super Admin can add staff" }
  if (!input.full_name.trim() || !input.email.trim()) return { ok: false, error: "Name and email are required" }
  if (input.password.length < 8) return { ok: false, error: "Temporary password must be at least 8 characters" }
  if (!input.roles.length) return { ok: false, error: "Give at least one role" }
  const admin = createAdminClient()
  const { data, error } = await admin.auth.admin.createUser({
    email: input.email.trim().toLowerCase(),
    password: input.password,
    email_confirm: true,
    user_metadata: { full_name: input.full_name.trim() },
  })
  if (error || !data.user) return { ok: false, error: error?.message ?? "Could not create the login" }
  const { error: e2 } = await admin.from("staff").insert({
    id: data.user.id,
    full_name: input.full_name.trim(),
    email: input.email.trim().toLowerCase(),
    phone: input.phone || null,
    designation: input.designation || null,
  })
  if (e2) return { ok: false, error: e2.message }
  const supabase = await getSupabase()
  const { error: e3 } = await supabase.rpc("set_staff_roles", { p_staff: data.user.id, p_roles: input.roles })
  if (e3) return { ok: false, error: clean(e3.message) }
  revalidatePath("/team")
  return { ok: true, data: data.user.id }
}

export async function updateStaffRoles(staffId: string, roles: { role_code: string; campus_id: string | null }[]) {
  return rpc("set_staff_roles", { p_staff: staffId, p_roles: roles }, ["/team"])
}
export async function setStaffActive(staffId: string, active: boolean) {
  return rpc("set_staff_active", { p_staff: staffId, p_active: active }, ["/team"])
}
