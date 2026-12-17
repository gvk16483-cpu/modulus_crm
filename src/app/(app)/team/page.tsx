import type { Metadata } from "next"
import Link from "next/link"
import { Mail, Phone } from "lucide-react"
import { PageHeader } from "@/components/app/page-header"
import { StatStrip } from "@/components/app/stat-card"
import { requireStaff, getSupabase, getReference, hasRole, isManager } from "@/lib/session"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { StaffEditor, AddStaffButton } from "@/components/app/staff-editor"
import { ROLE_LABEL, initials, timeAgo, todayIST } from "@/lib/format"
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

const GROUPS: { key: string; label: string; roles?: RoleCode[] }[] = [
  { key: "all", label: "Everyone" },
  { key: "counsel", label: "Counselors", roles: ["counselor"] },
  { key: "calls", label: "Telecallers", roles: ["telecaller"] },
  { key: "desk", label: "Front office", roles: ["front_office", "edp"] as RoleCode[] },
  { key: "mgmt", label: "Management", roles: ["center_head", "director", "super_admin"] },
  { key: "inactive", label: "Inactive" },
]

const ROLE_TONE: Partial<Record<string, string>> = {
  super_admin: "border-zinc-900/20 bg-zinc-900 text-white dark:bg-white dark:text-zinc-900",
  director: "border-violet-500/25 bg-violet-500/10 text-violet-700 dark:text-violet-300",
  center_head: "border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  counselor: "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  telecaller: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
}

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ g?: string }> }) {
  const { g = "all" } = await searchParams
  const me = await requireStaff()
  const admin = hasRole(me, "super_admin")
  const manager = isManager(me)
  const supabase = await getSupabase()
  const ref = await getReference()
  const today = todayIST()
  const [{ data }, { data: roles }, { data: work }, { data: done }] = await Promise.all([
    supabase.from("staff").select("id, full_name, email, phone, designation, is_active, last_seen_at, staff_roles!staff_roles_staff_id_fkey (role_code, campus_id)").order("is_active", { ascending: false }).order("full_name"),
    supabase.from("roles").select("code, name, is_global").order("sort_order"),
    manager ? supabase.from("task_list").select("assigned_to, bucket").eq("status", "pending").limit(5000) : Promise.resolve({ data: [] }),
    manager ? supabase.from("tasks").select("completed_by").eq("status", "done").gte("completed_at", `${today}T00:00:00+05:30`).limit(5000) : Promise.resolve({ data: [] }),
  ])
  const all = (data ?? []) as unknown as Row[]
  const campusCode = (id: string | null) => (id ? (ref.campuses.find((c) => c.id === id)?.code ?? "") : "All")
  const campuses = ref.campuses.map((c) => ({ id: c.id, code: c.code, name: c.name, is_active: c.is_active }))
  const roleOpts = (roles ?? []) as { code: RoleCode; name: string; is_global: boolean }[]

  const load = new Map<string, { open: number; overdue: number; done: number }>()
  for (const t of (work ?? []) as { assigned_to: string; bucket: string }[]) {
    const r = load.get(t.assigned_to) ?? { open: 0, overdue: 0, done: 0 }
    r.open++
    if (t.bucket === "overdue") r.overdue++
    load.set(t.assigned_to, r)
  }
  for (const t of (done ?? []) as { completed_by: string | null }[]) {
    if (!t.completed_by) continue
    const r = load.get(t.completed_by) ?? { open: 0, overdue: 0, done: 0 }
    r.done++
    load.set(t.completed_by, r)
  }

  const active = all.filter((s) => s.is_active)
  const group = GROUPS.find((x) => x.key === g) ?? GROUPS[0]
  const rows =
    group.key === "inactive"
      ? all.filter((s) => !s.is_active)
      : group.roles
        ? active.filter((s) => s.staff_roles.some((r) => group.roles!.includes(r.role_code)))
        : all
  const countFor = (x: (typeof GROUPS)[number]) =>
    x.key === "inactive" ? all.length - active.length : x.roles ? active.filter((s) => s.staff_roles.some((r) => x.roles!.includes(r.role_code))).length : all.length
  const online = (s: Row) => isOnline(s.last_seen_at)
  const dayStart = new Date(`${today}T00:00:00+05:30`).getTime()
  const seenToday = active.filter((s) => s.last_seen_at && new Date(s.last_seen_at).getTime() >= dayStart).length
  const totals = [...load.values()].reduce((a, b) => ({ open: a.open + b.open, overdue: a.overdue + b.overdue, done: a.done + b.done }), { open: 0, overdue: 0, done: 0 })

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader
        title={admin ? "Staff & roles" : "Team"}
        description={admin ? "Add logins, give one person several roles, and deactivate people who leave. History keeps their name." : "Who is on the admissions team and how much open work each person has."}
        actions={admin && <AddStaffButton roles={roleOpts} campuses={campuses} defaultCampus={me.primaryCampusId} />}
      />

      <StatStrip
        stats={[
          { label: "Active staff", value: active.length, hint: `${all.length - active.length} inactive` },
          { label: "Signed in today", value: seenToday, hint: `${active.filter(online).length} online now`, tone: "success" },
          ...(manager
            ? [
                { label: "Open work", value: totals.open, hint: `${totals.done} done today`, href: "/tasks?scope=team", tone: "brand" as const },
                { label: "Overdue", value: totals.overdue, hint: totals.overdue ? "Across the team" : "All clear", href: "/tasks?scope=team&tab=overdue", tone: "danger" as const },
              ]
            : []),
        ]}
      />

      <div className="flex flex-wrap gap-1.5">
        {GROUPS.map((x) => {
          const n = countFor(x)
          if (!n && x.key !== "all") return null
          return (
            <Link
              key={x.key}
              href={x.key === "all" ? "/team" : `/team?g=${x.key}`}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                group.key === x.key ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:border-foreground/30 hover:text-foreground",
              )}
            >
              {x.label}
              <span className="tabular opacity-60">{n}</span>
            </Link>
          )
        })}
      </div>

      <Card data-spotlight="off" className="gap-0 overflow-hidden py-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="px-5 py-3 font-medium">Person</th>
                <th className="hidden px-3 py-3 font-medium md:table-cell">Roles</th>
                {manager && <th className="px-3 py-3 text-right font-medium">Open work</th>}
                <th className="hidden px-3 py-3 text-right font-medium sm:table-cell">Last seen</th>
                {admin && <th className="w-12 px-3 py-3" />}
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((s) => {
                const l = load.get(s.id)
                return (
                  <tr key={s.id} className={cn("transition-colors hover:bg-muted/40", !s.is_active && "opacity-55")}>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <span className="relative grid size-9 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">
                          {initials(s.full_name)}
                          {online(s) && <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full bg-emerald-500 ring-2 ring-card" />}
                        </span>
                        <div className="grid min-w-0 gap-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">{s.full_name}</span>
                            {s.id === me.id && <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">You</Badge>}
                            {!s.is_active && <Badge variant="outline" className="h-5 px-1.5 text-[10px]">Inactive</Badge>}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                            {s.designation && <span>{s.designation}</span>}
                            <a href={`mailto:${s.email}`} className="inline-flex items-center gap-1 hover:text-foreground">
                              <Mail className="size-3" /> {s.email}
                            </a>
                            {s.phone && (
                              <a href={`tel:${s.phone}`} className="inline-flex items-center gap-1 tabular hover:text-foreground">
                                <Phone className="size-3" /> {s.phone}
                              </a>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap gap-1 md:hidden">
                            {s.staff_roles.map((r) => (
                              <RoleChip key={r.role_code + r.campus_id} code={r.role_code} campus={campusCode(r.campus_id)} />
                            ))}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="hidden px-3 py-3 md:table-cell">
                      <div className="flex flex-wrap gap-1">
                        {s.staff_roles.map((r) => (
                          <RoleChip key={r.role_code + r.campus_id} code={r.role_code} campus={campusCode(r.campus_id)} />
                        ))}
                        {s.staff_roles.length === 0 && <span className="text-xs text-muted-foreground">No role yet</span>}
                      </div>
                    </td>
                    {manager && (
                      <td className="px-3 py-3 text-right">
                        {l && l.open > 0 ? (
                          <Link href={`/tasks?scope=team&staff=${s.id}`} className="inline-grid justify-items-end gap-0.5 hover:underline">
                            <span className="tabular font-medium">{l.open}</span>
                            <span className={cn("text-xs tabular", l.overdue ? "text-rose-600 dark:text-rose-400" : "text-muted-foreground")}>
                              {l.overdue ? `${l.overdue} overdue` : `${l.done} done today`}
                            </span>
                          </Link>
                        ) : (
                          <span className="text-xs text-muted-foreground">{l?.done ? `${l.done} done today` : "Nothing open"}</span>
                        )}
                      </td>
                    )}
                    <td className="hidden px-3 py-3 text-right text-xs whitespace-nowrap text-muted-foreground sm:table-cell">
                      {online(s) ? <span className="font-medium text-emerald-600 dark:text-emerald-400">Online</span> : s.last_seen_at ? timeAgo(s.last_seen_at) : "Never signed in"}
                    </td>
                    {admin && (
                      <td className="px-3 py-3 text-right">
                        {s.id !== me.id && <StaffEditor staff={{ id: s.id, full_name: s.full_name, is_active: s.is_active, roles: s.staff_roles }} roles={roleOpts} campuses={campuses} />}
                      </td>
                    )}
                  </tr>
                )
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-16 text-center text-sm text-muted-foreground">Nobody here yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}

function isOnline(ts: string | null) {
  return !!ts && Date.now() - new Date(ts).getTime() < 15 * 60_000
}

function RoleChip({ code, campus }: { code: RoleCode; campus: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium", ROLE_TONE[code] ?? "bg-muted text-foreground/80")}>
      {ROLE_LABEL[code] ?? code}
      <span className="opacity-60">· {campus}</span>
    </span>
  )
}
