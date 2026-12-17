import type { Metadata } from "next"
import Link from "next/link"
import { ArrowUpRight, Flag, MapPin, UserPlus } from "lucide-react"
import { requireStaff, getSupabase, getReference, hasRole, isManager, can } from "@/lib/session"
import { WorkQueue } from "@/components/app/work-queue"
import { StatCard } from "@/components/app/stat-card"
import { Greeting } from "@/components/app/greeting"
import { InterestDot } from "@/components/app/interest"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { ROLE_LABEL, fmtDate, stageLabel, timeAgo, todayIST } from "@/lib/format"
import type { EnquiryRow, TaskRow } from "@/lib/types"

export const metadata: Metadata = { title: "Dashboard" }

type Lite = Pick<
  EnquiryRow,
  | "id" | "student_name" | "parent_name" | "enquiry_no" | "stage" | "interest_level" | "counselor_id" | "telecaller_id"
  | "created_at" | "enquiry_date" | "expected_visit_date" | "form_complete" | "source" | "channel" | "is_closed"
  | "open_flags" | "course_code" | "admission_class" | "first_visit_at" | "counselor_name"
>

export default async function DashboardPage() {
  const me = await requireStaff()
  const supabase = await getSupabase()
  const ref = await getReference()
  const today = todayIST()
  const monthStart = today.slice(0, 8) + "01"
  const manager = isManager(me)

  const [{ data: myTasks }, { data: enquiries }, campusTasks, doneToday, flags] = await Promise.all([
    supabase.from("task_list").select("*").eq("assigned_to", me.id).eq("status", "pending").order("due_date").order("due_time", { nullsFirst: false }).limit(300),
    supabase
      .from("enquiry_list")
      .select("id, student_name, parent_name, enquiry_no, stage, interest_level, counselor_id, telecaller_id, created_at, enquiry_date, expected_visit_date, form_complete, source, channel, is_closed, open_flags, course_code, admission_class, first_visit_at, counselor_name")
      .order("created_at", { ascending: false })
      .limit(5000),
    manager ? supabase.from("task_list").select("assigned_to, assignee_name, bucket").eq("status", "pending").limit(5000) : Promise.resolve({ data: [] }),
    supabase.from("tasks").select("assigned_to, completed_by").eq("status", "done").gte("completed_at", `${today}T00:00:00+05:30`).limit(5000),
    can(me, "escalation.manage")
      ? supabase.from("escalations").select("id, kind, level, reason, raised_at, enquiry:enquiry_id (id, student_name, enquiry_no)").eq("status", "open").order("raised_at").limit(6)
      : Promise.resolve({ data: [] }),
  ])

  const tasks = (myTasks ?? []) as TaskRow[]
  const all = (enquiries ?? []) as Lite[]
  const open = all.filter((e) => !e.is_closed)
  const mine = open.filter((e) => e.counselor_id === me.id)
  const overdue = tasks.filter((t) => t.bucket === "overdue").length
  const dueToday = tasks.filter((t) => t.bucket === "today").length
  const doneByMe = (doneToday.data ?? []).filter((t) => t.completed_by === me.id).length

  const stats: { label: string; value: number; hint?: string; href?: string; tone?: "default" | "danger" | "brand" | "success"; suffix?: string }[] = [
    { label: "Due today", value: dueToday, hint: `${doneByMe} done so far today`, href: "/tasks", tone: "brand" },
    { label: "Overdue", value: overdue, hint: overdue ? "Stays here until it's done" : "All clear", href: "/tasks?tab=overdue", tone: "danger" },
  ]
  if (hasRole(me, "counselor")) {
    stats.push(
      { label: "My active enquiries", value: mine.length, href: "/enquiries?mine=1" },
      { label: "Interested", value: mine.filter((e) => e.interest_level === "interested").length, hint: `${mine.filter((e) => e.interest_level === "undecided").length} undecided`, href: "/enquiries?mine=1&interest=interested", tone: "success" },
    )
  }
  if (hasRole(me, "front_office")) {
    stats.push(
      { label: "New enquiries today", value: all.filter((e) => e.enquiry_date === today).length, href: "/enquiries?created=today" },
      { label: "Needs a counselor", value: open.filter((e) => !e.counselor_id).length, href: "/enquiries?unassigned=1", tone: "danger" },
    )
  }
  if (hasRole(me, "telecaller") && !hasRole(me, "counselor")) {
    stats.push({ label: "Families I follow up", value: open.filter((e) => e.telecaller_id === me.id).length, href: "/enquiries?telecaller=me" })
  }
  if (manager) {
    const admitted = all.filter((e) => e.stage === "admitted").length
    stats.push(
      { label: "Active enquiries", value: open.length, hint: `${all.filter((e) => e.created_at >= monthStart).length} new this month`, href: "/enquiries" },
      { label: "Team overdue", value: (campusTasks.data ?? []).filter((t) => t.bucket === "overdue").length, href: "/tasks?scope=team&tab=overdue", tone: "danger" },
      { label: "Open flags", value: (flags.data ?? []).length, href: "/flags", tone: "danger" },
      { label: "Conversion", value: all.length ? Math.round((admitted * 100) / all.length) : 0, suffix: "%", hint: `${admitted} admitted of ${all.length}` },
    )
  }
  const seen = new Set<string>()
  const kpis = stats.filter((s) => (seen.has(s.label) ? false : (seen.add(s.label), true))).slice(0, 8)

  const lists = { purposes: ref.lists.followup_purpose ?? [], noResponse: ref.lists.no_response_reason ?? [] }
  const purposeLabels = Object.fromEntries((ref.lists.followup_purpose ?? []).map((p) => [p.code, p.label]))

  // Front office queues
  const unassigned = open.filter((e) => !e.counselor_id).slice(0, 6)
  const visitsToday = open.filter((e) => e.expected_visit_date === today)
  const incomplete = open.filter((e) => !e.form_complete).length

  // Team performance (Center Head / Director)
  const team = new Map<string, { name: string; pending: number; overdue: number; done: number }>()
  for (const t of campusTasks.data ?? []) {
    const r = team.get(t.assigned_to) ?? { name: t.assignee_name ?? "—", pending: 0, overdue: 0, done: 0 }
    r.pending++
    if (t.bucket === "overdue") r.overdue++
    team.set(t.assigned_to, r)
  }
  for (const t of doneToday.data ?? []) {
    const r = team.get(t.assigned_to)
    if (r) r.done++
  }

  const interestMix = (["interested", "undecided", "not_interested"] as const).map((k) => ({
    k,
    n: (hasRole(me, "counselor") && !manager ? mine : open).filter((e) => e.interest_level === k).length,
  }))
  const mixTotal = interestMix.reduce((a, b) => a + b.n, 0) || 1

  const bySource = Object.entries(
    all.reduce<Record<string, number>>((acc, e) => {
      const k = e.source ?? "unknown"
      acc[k] = (acc[k] ?? 0) + 1
      return acc
    }, {}),
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
  const srcMax = Math.max(1, ...bySource.map(([, n]) => n))

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <Greeting name={me.full_name.split(" ")[0]} subtitle={`${tasks.filter((t) => t.bucket !== "upcoming").length} things need you today`} roles={me.roleCodes.map((r) => ROLE_LABEL[r])} />

      <div className={kpis.length > 4 ? "grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6" : "grid grid-cols-2 gap-3 md:grid-cols-4"}>
        {kpis.map((s) => (
          <StatCard key={s.label} {...s} />
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Card className="gap-0 overflow-hidden py-0">
          <CardHeader className="border-b px-4 py-4 sm:px-5">
            <CardTitle className="text-base">My work</CardTitle>
            <CardDescription>Follow-ups, visits and tasks from all your roles, in one list.</CardDescription>
          </CardHeader>
          <WorkQueue tasks={tasks} lists={lists} purposeLabels={purposeLabels} compact />
        </Card>

        <div className="space-y-6">
          {(flags.data ?? []).length > 0 && (
            <Card className="gap-0 py-0">
              <CardHeader className="flex flex-row items-center justify-between border-b px-5 py-4">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Flag className="size-4 text-rose-500" /> Needs attention
                </CardTitle>
                <Link href="/flags" className="text-xs text-muted-foreground hover:text-foreground">All flags</Link>
              </CardHeader>
              <ul className="divide-y">
                {(flags.data ?? []).map((f) => {
                  const e = f.enquiry as unknown as { id: string; student_name: string; enquiry_no: string }
                  return (
                    <li key={f.id}>
                      <Link href={`/enquiries/${e.id}`} className="flex items-start gap-3 px-5 py-3 hover:bg-muted/50">
                        <span className="mt-1.5 size-2 shrink-0 rounded-full bg-rose-500" />
                        <div className="grid min-w-0 gap-0.5">
                          <span className="truncate text-sm font-medium">{e.student_name}</span>
                          <span className="line-clamp-2 text-xs text-muted-foreground">{f.reason}</span>
                        </div>
                        {f.level === "director" && <Badge variant="destructive" className="ml-auto shrink-0">Director</Badge>}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </Card>
          )}

          {hasRole(me, "front_office", "center_head") && (
            <Card className="gap-0 py-0">
              <CardHeader className="border-b px-5 py-4">
                <CardTitle className="flex items-center gap-2 text-base">
                  <UserPlus className="size-4 text-brand" /> Front desk
                </CardTitle>
                <CardDescription>
                  {visitsToday.length} expected visits today · {incomplete} forms incomplete
                </CardDescription>
              </CardHeader>
              {visitsToday.length > 0 && (
                <ul className="divide-y border-b">
                  {visitsToday.map((e) => (
                    <li key={e.id}>
                      <Link href={`/enquiries/${e.id}`} className="flex items-center gap-3 px-5 py-2.5 hover:bg-muted/50">
                        <MapPin className="size-4 text-muted-foreground" />
                        <span className="flex-1 truncate text-sm">{e.student_name}</span>
                        {e.first_visit_at ? <Badge variant="secondary">Arrived</Badge> : <span className="text-xs text-muted-foreground">Expected</span>}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <div className="px-5 pt-3 pb-1 text-xs font-medium text-muted-foreground">Needs a counselor</div>
              {unassigned.length === 0 ? (
                <p className="px-5 pb-4 text-sm text-muted-foreground">Every enquiry has an owner.</p>
              ) : (
                <ul className="pb-2">
                  {unassigned.map((e) => (
                    <li key={e.id}>
                      <Link href={`/enquiries/${e.id}`} className="flex items-center gap-3 px-5 py-2 hover:bg-muted/50">
                        <span className="size-1.5 rounded-full bg-amber-500" />
                        <span className="flex-1 truncate text-sm">{e.student_name}</span>
                        <span className="text-xs text-muted-foreground">{e.channel === "website" ? "Website" : timeAgo(e.created_at)}</span>
                        <ArrowUpRight className="size-3.5 text-muted-foreground" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}

          {(hasRole(me, "counselor") || manager) && (
            <Card className="gap-4">
              <CardHeader>
                <CardTitle className="text-base">Interest right now</CardTitle>
                <CardDescription>{manager ? "All active enquiries" : "Your active enquiries"}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex h-2.5 overflow-hidden rounded-full bg-muted">
                  {interestMix.map(({ k, n }) => (
                    <div key={k} style={{ width: `${(n * 100) / mixTotal}%` }} className={k === "interested" ? "bg-emerald-500" : k === "undecided" ? "bg-amber-500" : "bg-rose-500"} />
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  {interestMix.map(({ k, n }) => (
                    <Link key={k} href={`/enquiries?interest=${k}${manager ? "" : "&mine=1"}`} className="rounded-lg p-2 hover:bg-muted">
                      <div className="text-xl font-semibold tabular">{n}</div>
                      <div className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
                        <InterestDot level={k} /> {k === "not_interested" ? "Not interested" : k[0].toUpperCase() + k.slice(1)}
                      </div>
                    </Link>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {manager && (
        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <Card className="gap-0 py-0">
            <CardHeader className="border-b px-5 py-4">
              <CardTitle className="text-base">Team today</CardTitle>
              <CardDescription>Open work and what got done today, by person.</CardDescription>
            </CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="px-5 py-2.5 font-medium">Staff</th>
                    <th className="px-3 py-2.5 text-right font-medium">Open</th>
                    <th className="px-3 py-2.5 text-right font-medium">Overdue</th>
                    <th className="px-5 py-2.5 text-right font-medium">Done today</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {[...team.entries()].sort((a, b) => b[1].overdue - a[1].overdue).map(([id, r]) => (
                    <tr key={id} className="hover:bg-muted/40">
                      <td className="px-5 py-2.5">
                        <Link href={`/tasks?scope=team&staff=${id}`} className="hover:underline">{r.name}</Link>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular">{r.pending}</td>
                      <td className={`px-3 py-2.5 text-right tabular ${r.overdue ? "font-medium text-rose-600 dark:text-rose-400" : "text-muted-foreground"}`}>{r.overdue}</td>
                      <td className="px-5 py-2.5 text-right tabular">{r.done}</td>
                    </tr>
                  ))}
                  {team.size === 0 && (
                    <tr>
                      <td colSpan={4} className="px-5 py-8 text-center text-muted-foreground">No open work yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
          <Card className="gap-4">
            <CardHeader>
              <CardTitle className="text-base">Where enquiries come from</CardTitle>
              <CardDescription>All enquiries this year</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {bySource.map(([k, n]) => (
                <div key={k} className="grid gap-1">
                  <div className="flex justify-between text-xs">
                    <span>{ref.label("source", k) ?? "Not recorded"}</span>
                    <span className="text-muted-foreground tabular">{n}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-brand" style={{ width: `${(n * 100) / srcMax}%` }} />
                  </div>
                </div>
              ))}
              {bySource.length === 0 && <p className="text-sm text-muted-foreground">No enquiries yet.</p>}
            </CardContent>
          </Card>
        </div>
      )}

      {hasRole(me, "counselor") && mine.length > 0 && (
        <Card className="gap-0 py-0">
          <CardHeader className="flex flex-row items-center justify-between border-b px-5 py-4">
            <div>
              <CardTitle className="text-base">Recently assigned to me</CardTitle>
            </div>
            <Link href="/enquiries?mine=1" className="text-xs text-muted-foreground hover:text-foreground">All my enquiries</Link>
          </CardHeader>
          <ul className="grid divide-y sm:grid-cols-2 sm:divide-y-0">
            {mine.slice(0, 6).map((e) => (
              <li key={e.id} className="sm:border-b">
                <Link href={`/enquiries/${e.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-muted/50">
                  <InterestDot level={e.interest_level} />
                  <div className="grid min-w-0 flex-1">
                    <span className="truncate text-sm font-medium">{e.student_name}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {[e.course_code, stageLabel(e.stage), fmtDate(e.enquiry_date)].filter(Boolean).join(" · ")}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
