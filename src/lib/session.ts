import "server-only"
import { cache } from "react"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import type { CurrentStaff, Course, PickItem, RoleCode } from "./types"

export const getSupabase = cache(createClient)

export const getCurrentStaff = cache(async (): Promise<CurrentStaff | null> => {
  const supabase = await getSupabase()
  const { data: claims } = await supabase.auth.getClaims()
  const uid = claims?.claims?.sub
  if (!uid) return null
  const [{ data: staff }, { data: roles }] = await Promise.all([
    supabase.from("staff").select("id, full_name, email, designation, is_active").eq("id", uid).maybeSingle(),
    supabase.from("staff_roles").select("role_code, campus_id").eq("staff_id", uid),
  ])
  if (!staff || !staff.is_active) return null
  const roleCodes = [...new Set((roles ?? []).map((r) => r.role_code as RoleCode))]
  const { data: perms } = await supabase.from("role_permissions").select("permission_code").in("role_code", roleCodes.length ? roleCodes : ["-"])
  const isGlobal = (roles ?? []).some((r) => r.campus_id === null)
  let campusIds = [...new Set((roles ?? []).map((r) => r.campus_id).filter(Boolean))] as string[]
  if (isGlobal) {
    const { data: campuses } = await supabase.from("campuses").select("id").eq("is_active", true).order("sort_order")
    campusIds = (campuses ?? []).map((c) => c.id)
  }
  const permissions = roleCodes.includes("super_admin") ? ["*"] : [...new Set((perms ?? []).map((p) => p.permission_code))]
  return {
    id: staff.id,
    full_name: staff.full_name,
    email: staff.email,
    designation: staff.designation,
    roles: (roles ?? []) as CurrentStaff["roles"],
    roleCodes,
    permissions,
    campusIds,
    primaryCampusId: campusIds[0] ?? null,
    isGlobal,
  }
})

export async function requireStaff() {
  const me = await getCurrentStaff()
  if (!me) redirect("/login?error=no-staff")
  return me
}

export function can(me: CurrentStaff, perm: string) {
  return me.permissions.includes("*") || me.permissions.includes(perm)
}

export function hasRole(me: CurrentStaff, ...roles: RoleCode[]) {
  return roles.some((r) => me.roleCodes.includes(r))
}

export function isManager(me: CurrentStaff) {
  return hasRole(me, "super_admin", "director", "center_head")
}

export const getReference = cache(async () => {
  const supabase = await getSupabase()
  const [{ data: picks }, { data: courses }, { data: campuses }] = await Promise.all([
    supabase.from("pick_list_items").select("list, code, label, needs_detail").eq("is_active", true).order("sort_order"),
    supabase.from("courses").select("id, code, name, min_class, max_class, duration_years").eq("is_active", true).order("sort_order"),
    supabase.from("campuses").select("id, code, name, is_active").order("sort_order"),
  ])
  const lists: Record<string, PickItem[]> = {}
  for (const p of (picks ?? []) as PickItem[]) (lists[p.list] ??= []).push(p)
  const label = (list: string, code: string | null | undefined) =>
    code ? (lists[list]?.find((p) => p.code === code)?.label ?? code.replace(/_/g, " ")) : null
  return { lists, courses: (courses ?? []) as Course[], campuses: campuses ?? [], label }
})

/** Active staff at a campus holding a role, with their open workload. */
export async function getCampusStaff(campusId: string) {
  const supabase = await getSupabase()
  const [{ data: rows }, { data: load }] = await Promise.all([
    supabase.from("staff_roles").select("role_code, campus_id, staff:staff_id (id, full_name, is_active, designation)").or(`campus_id.eq.${campusId},campus_id.is.null`),
    supabase.from("task_list").select("assigned_to, bucket").eq("campus_id", campusId).eq("status", "pending"),
  ])
  const map = new Map<string, { id: string; full_name: string; designation: string | null; roles: RoleCode[]; pending: number; overdue: number }>()
  for (const r of rows ?? []) {
    const s = r.staff as unknown as { id: string; full_name: string; is_active: boolean; designation: string | null } | null
    if (!s || !s.is_active) continue
    const cur = map.get(s.id) ?? { id: s.id, full_name: s.full_name, designation: s.designation, roles: [], pending: 0, overdue: 0 }
    cur.roles.push(r.role_code as RoleCode)
    map.set(s.id, cur)
  }
  for (const t of load ?? []) {
    const cur = map.get(t.assigned_to)
    if (!cur) continue
    cur.pending++
    if (t.bucket === "overdue") cur.overdue++
  }
  return [...map.values()].sort((a, b) => a.full_name.localeCompare(b.full_name))
}
