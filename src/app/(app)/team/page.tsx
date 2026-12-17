import type { Metadata } from "next"
import { requireStaff, getSupabase, getReference, hasRole } from "@/lib/session"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { StaffEditor, AddStaffButton } from "@/components/app/staff-editor"
import { ROLE_LABEL, initials, timeAgo } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { RoleCode } from "@/lib/types"

export const metadata: Metadata = { title: "Team" }

type Row = {
  id: string
  full_name: string
  email: string
  phone: string | null
  designation: string | null
  is_active: boolean
  last_seen_at: string | null
  staff_roles: { role_code: RoleCode; campus_id: string | null }[]
}

export default async function TeamPage() {
  const me = await requireStaff()
  const admin = hasRole(me, "super_admin")
  const supabase = await getSupabase()
  const ref = await getReference()
  const [{ data }, { data: roles }] = await Promise.all([
    supabase.from("staff").select("id, full_name, email, phone, designation, is_active, last_seen_at, staff_roles (role_code, campus_id)").order("is_active", { ascending: false }).order("full_name"),
    supabase.from("roles").select("code, name, is_global").order("sort_order"),
  ])
  const rows = (data ?? []) as unknown as Row[]
  const campusCode = (id: string | null) => (id ? (ref.campuses.find((c) => c.id === id)?.code ?? "") : "All campuses")
  const campuses = ref.campuses.map((c) => ({ id: c.id, code: c.code, name: c.name, is_active: c.is_active }))
  const roleOpts = (roles ?? []) as { code: RoleCode; name: string; is_global: boolean }[]

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{admin ? "Staff & roles" : "Team"}</h1>
          <p className="text-sm text-muted-foreground">
            {admin ? "Add logins, give one person several roles, and deactivate people who leave. History keeps their name." : "Everyone working on admissions."}
          </p>
        </div>
        {admin && <AddStaffButton roles={roleOpts} campuses={campuses} defaultCampus={me.primaryCampusId} />}
      </div>

      <Card className="gap-0 py-0">
        <ul className="divide-y">
          {rows.map((s) => (
            <li key={s.id} className={cn("flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center", !s.is_active && "opacity-55")}>
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-sm font-semibold">{initials(s.full_name)}</span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{s.full_name}</span>
                    {!s.is_active && <Badge variant="outline">Inactive</Badge>}
                    {s.id === me.id && <Badge variant="secondary">You</Badge>}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {[s.designation, s.email, s.phone].filter(Boolean).join(" · ")}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 sm:max-w-[45%] sm:justify-end">
                {s.staff_roles.map((r) => (
                  <span key={r.role_code + r.campus_id} className="rounded-md bg-muted px-2 py-0.5 text-xs">
                    {ROLE_LABEL[r.role_code] ?? r.role_code} <span className="text-muted-foreground">· {campusCode(r.campus_id)}</span>
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-3 sm:w-48 sm:justify-end">
                <span className="text-xs text-muted-foreground">{s.last_seen_at ? `Seen ${timeAgo(s.last_seen_at)}` : "Never signed in"}</span>
                {admin && s.id !== me.id && <StaffEditor staff={{ id: s.id, full_name: s.full_name, is_active: s.is_active, roles: s.staff_roles }} roles={roleOpts} campuses={campuses} />}
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
