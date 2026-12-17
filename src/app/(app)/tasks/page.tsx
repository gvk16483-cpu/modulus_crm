import type { Metadata } from "next"
import Link from "next/link"
import { requireStaff, getSupabase, getReference, getCampusStaff, isManager, can } from "@/lib/session"
import { WorkQueue } from "@/components/app/work-queue"
import { NewTaskButton } from "@/components/app/new-task"
import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import type { TaskRow } from "@/lib/types"

export const metadata: Metadata = { title: "My work" }

type SP = { tab?: string; type?: string; scope?: string; staff?: string }

export default async function TasksPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const me = await requireStaff()
  const supabase = await getSupabase()
  const ref = await getReference()
  const manager = isManager(me)
  const team = manager && sp.scope === "team"

  let q = supabase.from("task_list").select("*").eq("status", "pending").order("due_date").order("due_time", { nullsFirst: false }).limit(1000)
  if (!team) q = q.eq("assigned_to", me.id)
  else if (sp.staff) q = q.eq("assigned_to", sp.staff)
  if (sp.type) q = q.eq("task_type", sp.type)
  const [{ data }, staff] = await Promise.all([q, me.primaryCampusId ? getCampusStaff(me.primaryCampusId) : Promise.resolve([])])
  const tasks = (data ?? []) as TaskRow[]

  const lists = { purposes: ref.lists.followup_purpose ?? [], noResponse: ref.lists.no_response_reason ?? [] }
  const purposeLabels = Object.fromEntries((ref.lists.followup_purpose ?? []).map((p) => [p.code, p.label]))
  const tab = sp.tab === "overdue" || sp.tab === "today" || sp.tab === "upcoming" ? sp.tab : undefined
  const link = (p: Partial<SP>) => {
    const u = new URLSearchParams()
    const m = { ...sp, ...p }
    for (const [k, v] of Object.entries(m)) if (v) u.set(k, v)
    return `/tasks${u.size ? `?${u}` : ""}`
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{sp.type === "follow_up" ? "Call queue" : team ? "Team work" : "My work"}</h1>
          <p className="text-sm text-muted-foreground">
            {team ? "Everything pending across the campus." : "Everything assigned to you, from all your roles. Overdue items stay until they're done."}
          </p>
        </div>
        <NewTaskButton staff={staff.map((s) => ({ id: s.id, full_name: s.full_name }))} canAssign={can(me, "task.assign")} meId={me.id} />
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        {manager && (
          <div className="flex rounded-lg bg-muted p-0.5">
            {[
              ["Mine", undefined],
              ["Team", "team"],
            ].map(([l, v]) => (
              <Link key={l} href={link({ scope: v, staff: undefined })} className={cn("rounded-md px-3 py-1", (sp.scope ?? undefined) === v && "bg-background shadow-sm")}>
                {l}
              </Link>
            ))}
          </div>
        )}
        <div className="flex rounded-lg bg-muted p-0.5">
          {[
            ["All", undefined],
            ["Calls", "follow_up"],
            ["Visits", "visit"],
            ["Counseling", "counseling"],
            ["Other", "general"],
          ].map(([l, v]) => (
            <Link key={l} href={link({ type: v })} className={cn("rounded-md px-3 py-1", sp.type === v && "bg-background shadow-sm")}>
              {l}
            </Link>
          ))}
        </div>
        {team && (
          <div className="flex flex-wrap gap-1">
            {staff
              .filter((s) => s.pending > 0)
              .map((s) => (
                <Link key={s.id} href={link({ staff: sp.staff === s.id ? undefined : s.id })} className={cn("rounded-full border px-2.5 py-1 text-xs", sp.staff === s.id ? "border-foreground bg-foreground text-background" : "hover:border-foreground/30")}>
                  {s.full_name.split(" ")[0]} <span className="opacity-60 tabular">{s.pending}</span>
                  {s.overdue > 0 && <span className="ml-1 text-rose-500 tabular">{s.overdue}</span>}
                </Link>
              ))}
          </div>
        )}
      </div>

      <Card className="gap-0 py-0">
        <WorkQueue key={JSON.stringify(sp)} tasks={tasks} lists={lists} purposeLabels={purposeLabels} showAssignee={team} defaultTab={tab} />
      </Card>
    </div>
  )
}
