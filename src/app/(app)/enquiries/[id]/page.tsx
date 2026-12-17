import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Ban, CalendarClock, Flag, GraduationCap, Lightbulb, Mail, MapPin, MessageCircle, Phone, School, UserRound } from "lucide-react"
import { requireStaff, getSupabase, getReference, getCampusStaff, can, isManager } from "@/lib/session"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { InterestBadge } from "@/components/app/interest"
import { EnquiryActions } from "@/components/app/enquiry-actions"
import { Timeline } from "@/components/app/timeline"
import { ConcernsPanel } from "@/components/app/concerns-panel"
import { StageStepper } from "@/components/app/stage-stepper"
import { conversationStarters } from "@/lib/starters"
import { fmtDate, fmtDateTime, fmtTime, initials, phoneHref, prettyPhone, relativeDay, timeAgo, whatsappHref } from "@/lib/format"
import type { EnquiryRow, TaskRow, TimelineItem } from "@/lib/types"
import { cn } from "@/lib/utils"

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const supabase = await getSupabase()
  const { data } = await supabase.from("enquiries").select("student_name").eq("id", id).maybeSingle()
  return { title: data?.student_name ?? "Enquiry" }
}

const TONES: Record<string, string> = {
  brand: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  sky: "bg-sky-500/10 text-sky-700 dark:text-sky-400",
  emerald: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  violet: "bg-violet-500/10 text-violet-700 dark:text-violet-400",
  rose: "bg-rose-500/10 text-rose-700 dark:text-rose-400",
}

export default async function EnquiryPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ log?: string }> }) {
  const { id } = await params
  const { log } = await searchParams
  const me = await requireStaff()
  const supabase = await getSupabase()
  const ref = await getReference()

  const { data: e } = await supabase.from("enquiry_list").select("*").eq("id", id).maybeSingle<EnquiryRow>()
  if (!e) notFound()

  const [{ data: timeline }, { data: concerns }, { data: tasks }, { data: activity }, { data: fus }, { data: flags }, staff] = await Promise.all([
    supabase.from("enquiry_timeline").select("*").eq("enquiry_id", id).order("created_at", { ascending: false }),
    supabase.from("parent_concerns").select("*, raiser:raised_by (full_name), addresser:addressed_by (full_name)").eq("enquiry_id", id).order("raised_at", { ascending: false }),
    supabase.from("task_list").select("*").eq("enquiry_id", id).order("status").order("due_date", { ascending: false }).limit(50),
    supabase.from("activity_log").select("id, action, summary, created_at, actor:actor_id (full_name)").eq("enquiry_id", id).order("created_at", { ascending: false }).limit(100),
    supabase.from("follow_ups").select("outcome, created_at").eq("enquiry_id", id),
    supabase.from("escalations").select("id, kind, level, reason, raised_at").eq("enquiry_id", id).eq("status", "open"),
    getCampusStaff(e.campus_id),
  ])

  const items = (timeline ?? []) as TimelineItem[]
  const taskRows = (tasks ?? []) as TaskRow[]
  const pendingTasks = taskRows.filter((t) => t.status === "pending")
  const nextTask = [...pendingTasks].sort((a, b) => (a.due_date + (a.due_time ?? "")).localeCompare(b.due_date + (b.due_time ?? "")))[0]
  const attempts = (fus ?? []).length
  const reached = (fus ?? []).filter((f) => f.outcome === "reached").length
  const pendingConcerns = (concerns ?? []).filter((c) => c.status === "pending").length
  const starters = conversationStarters(e, { boardLabel: ref.label("board", e.board), sourceLabel: ref.label("source", e.source), pendingConcerns })
  const lastTc = items.find((i) => i.kind === "follow_up" && i.actor_id === e.telecaller_id)

  const isOwner = e.counselor_id === me.id
  const perms = {
    log: can(me, "followup.log") && (isManager(me) || isOwner || e.telecaller_id === me.id || pendingTasks.some((t) => t.assigned_to === me.id) || (!e.counselor_id && me.roleCodes.includes("front_office"))),
    counsel: can(me, "counseling.log") && (isOwner || isManager(me)),
    visit: can(me, "visit.record"),
    edit: can(me, "enquiry.edit_any") || (can(me, "enquiry.edit_own") && isOwner),
    assignCounselor: e.counselor_id ? can(me, "enquiry.reassign") : can(me, "enquiry.assign_counselor") || e.telecaller_id === me.id,
    followupOwner: isOwner || can(me, "enquiry.reassign") || (!e.counselor_id && can(me, "enquiry.assign_telecaller")),
    close: can(me, "enquiry.close") && (isOwner || isManager(me)),
    stage: isOwner || isManager(me),
    flag: can(me, "escalation.manage"),
    dnc: can(me, "dnc.set") || e.telecaller_id === me.id,
    liftDnc: isOwner || isManager(me),
    task: true,
    management: isManager(me),
  }

  const facts: { icon: React.ElementType; label: string; value: React.ReactNode }[] = [
    { icon: GraduationCap, label: "Programme", value: [e.course_name, e.admission_class && `Class ${e.admission_class}`].filter(Boolean).join(" · ") || "—" },
    { icon: School, label: "Now", value: [e.present_class && `Class ${e.present_class}`, ref.label("board", e.board)].filter(Boolean).join(" · ") || "—" },
    { icon: MapPin, label: "Preference", value: e.admission_type === "hostel" ? "Hostel" : e.admission_type === "day" ? "Day scholar" : "—" },
    { icon: UserRound, label: "Counselor", value: e.counselor_name ?? <span className="text-amber-600 dark:text-amber-400">Not assigned</span> },
    { icon: Phone, label: "Follow-ups by", value: e.telecaller_name ? `${e.telecaller_name} (TC)` : e.counselor_name ? "Counselor" : "—" },
  ]

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      {e.do_not_contact && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/8 px-4 py-3 text-sm">
          <Ban className="mt-0.5 size-4 shrink-0 text-rose-600" />
          <div>
            <span className="font-medium text-rose-700 dark:text-rose-400">Do not contact.</span> <span className="text-muted-foreground">{e.dnc_reason}</span>
          </div>
        </div>
      )}
      {(flags ?? []).map((f) => (
        <div key={f.id} className="flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/5 px-4 py-3 text-sm">
          <Flag className="mt-0.5 size-4 shrink-0 text-rose-600" />
          <div className="flex-1">
            <span className="font-medium">Flagged to {f.level === "director" ? "the Director" : "the Center Head"}.</span> <span className="text-muted-foreground">{f.reason} · {timeAgo(f.raised_at)}</span>
          </div>
          {perms.flag && <Link href="/flags" className="text-xs font-medium underline-offset-2 hover:underline">Resolve</Link>}
        </div>
      ))}

      {/* Header */}
      <Card className="gap-0 overflow-hidden py-0">
        <div className="relative flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-start">
          <div className="absolute inset-x-0 top-0 h-24 bg-[radial-gradient(ellipse_at_top_left,color-mix(in_oklch,var(--brand)_18%,transparent),transparent_70%)]" />
          <div className="relative flex min-w-0 flex-1 gap-4">
            <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-zinc-950 text-lg font-semibold text-brand ring-1 ring-black/5 dark:ring-white/10">{initials(e.student_name)}</div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-tight">{e.student_name}</h1>
                <InterestBadge level={e.interest_level} />
                {e.student_code && <Badge variant="secondary" className="font-mono">{e.student_code}</Badge>}
              </div>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                <span className="font-mono">{e.enquiry_no}</span>
                <span>·</span>
                <span>{e.campus_name}</span>
                <span>·</span>
                <span>Enquired {fmtDate(e.enquiry_date, { day: "numeric", month: "short", year: "numeric" })} via {ref.label("channel", e.channel)}</span>
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">{e.parent_name ?? "Parent"}</span>
                {e.parent_relation && <span className="text-muted-foreground">({ref.label("relation", e.parent_relation)})</span>}
                {[e.mobile1, e.mobile2].filter(Boolean).map((m) => (
                  <span key={m} className="inline-flex items-center overflow-hidden rounded-lg border">
                    <a href={phoneHref(m)} className="flex items-center gap-1.5 px-2.5 py-1 tabular hover:bg-muted">
                      <Phone className="size-3.5" /> {prettyPhone(m)}
                    </a>
                    <a href={whatsappHref(m)} target="_blank" rel="noreferrer" className="border-l px-2 py-1 text-emerald-600 hover:bg-muted" aria-label="WhatsApp">
                      <MessageCircle className="size-3.5" />
                    </a>
                  </span>
                ))}
                {e.email && (
                  <a href={`mailto:${e.email}`} className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground">
                    <Mail className="size-3.5" /> {e.email}
                  </a>
                )}
              </div>
            </div>
          </div>
          <div className="relative">
            <EnquiryActions
              enquiry={e}
              perms={perms}
              staff={staff}
              lists={{ purposes: ref.lists.followup_purpose ?? [], noResponse: ref.lists.no_response_reason ?? [], concern: ref.lists.concern ?? [], closeReason: ref.lists.close_reason ?? [] }}
              pendingConcerns={(concerns ?? []).filter((c) => c.status === "pending").map((c) => ({ id: c.id, category: c.category, description: c.description }))}
              nextTask={nextTask ?? null}
              autoOpenLog={log === "1"}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 border-t sm:grid-cols-3 lg:grid-cols-5">
          {facts.map((f) => (
            <div key={f.label} className="flex items-center gap-3 border-b px-5 py-3 sm:border-r lg:border-b-0 [&:last-child]:border-r-0">
              <f.icon className="size-4 shrink-0 text-muted-foreground" />
              <div className="grid min-w-0">
                <span className="text-[11px] text-muted-foreground">{f.label}</span>
                <span className="truncate text-sm font-medium">{f.value}</span>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <StageStepper stage={e.stage} />

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0">
          <Tabs defaultValue="timeline" className="gap-4">
            <TabsList className="w-full justify-start overflow-x-auto sm:w-auto">
              <TabsTrigger value="timeline">Conversations</TabsTrigger>
              <TabsTrigger value="details">Biodata</TabsTrigger>
              <TabsTrigger value="concerns">
                Concerns {pendingConcerns > 0 && <span className="ml-1 rounded-full bg-rose-500/12 px-1.5 text-[10px] text-rose-600">{pendingConcerns}</span>}
              </TabsTrigger>
              <TabsTrigger value="tasks">Tasks</TabsTrigger>
              <TabsTrigger value="history">Audit</TabsTrigger>
            </TabsList>

            <TabsContent value="timeline">
              <Timeline items={items} enquiryId={e.id} labels={{ noResponse: Object.fromEntries((ref.lists.no_response_reason ?? []).map((x) => [x.code, x.label])), purpose: Object.fromEntries((ref.lists.followup_purpose ?? []).map((x) => [x.code, x.label])), close: Object.fromEntries((ref.lists.close_reason ?? []).map((x) => [x.code, x.label])) }} canManagement={perms.management} initialRemarks={e.initial_remarks} />
            </TabsContent>

            <TabsContent value="details">
              <Card>
                <CardContent className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                  {(
                    [
                      ["Date of birth", e.dob ? fmtDate(e.dob, { day: "numeric", month: "long", year: "numeric" }) : null],
                      ["Gender", e.gender],
                      ["Present class", e.present_class && `Class ${e.present_class}`],
                      ["Admission into", e.admission_class && `Class ${e.admission_class}`],
                      ["Board", ref.label("board", e.board)],
                      ["School", e.school_name],
                      ["Programme", e.course_name],
                      ["Hostel / day", e.admission_type === "hostel" ? "Hostel" : e.admission_type === "day" ? "Day scholar" : null],
                      ["Academic performance", e.academic_performance],
                      ["Student's goal", e.student_goal],
                      ["Parent", e.parent_name],
                      ["Occupation", e.parent_occupation],
                      ["Locality", e.locality],
                      ["Address", e.address],
                      ["Siblings", e.sibling_details],
                      ["Source", [ref.label("source", e.source), e.source_detail].filter(Boolean).join(" · ")],
                      ["Main concern", e.primary_concern],
                      ["Other institutes", e.other_institutes],
                      ["Fee expectation", e.fee_expectation],
                      ["Best time to call", e.preferred_contact_time],
                      ["Expected decision", e.expected_decision_date && fmtDate(e.expected_decision_date)],
                      ["Expected visit", e.expected_visit_date && fmtDate(e.expected_visit_date)],
                    ] as [string, string | null][]
                  ).map(([k, val]) => (
                    <div key={k} className="grid gap-0.5">
                      <span className="text-xs text-muted-foreground">{k}</span>
                      <span className={cn("text-sm", !val && "text-muted-foreground/60")}>{val || "Not recorded"}</span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="concerns">
              <ConcernsPanel enquiryId={e.id} concerns={(concerns ?? []) as never} categories={ref.lists.concern ?? []} canAddress={isOwner || isManager(me)} canAdd={perms.log || perms.counsel} />
            </TabsContent>

            <TabsContent value="tasks">
              <Card className="gap-0 py-0">
                <ul className="divide-y">
                  {taskRows.length === 0 && <li className="px-5 py-10 text-center text-sm text-muted-foreground">No tasks yet.</li>}
                  {taskRows.map((t) => (
                    <li key={t.id} className="flex items-center gap-3 px-5 py-3">
                      <span className={cn("size-2 rounded-full", t.status === "pending" ? (t.bucket === "overdue" ? "bg-rose-500" : "bg-brand") : t.status === "done" ? "bg-emerald-500" : "bg-zinc-300")} />
                      <div className="grid min-w-0 flex-1">
                        <span className={cn("truncate text-sm", t.status !== "pending" && "text-muted-foreground line-through decoration-muted-foreground/40")}>{t.title}</span>
                        <span className="truncate text-xs text-muted-foreground">
                          {t.assignee_name}
                          {t.assigner_name && t.assigner_name !== t.assignee_name ? ` · from ${t.assigner_name}` : ""}
                          {t.description ? ` · ${t.description}` : ""}
                        </span>
                      </div>
                      <span className="text-right text-xs text-muted-foreground tabular">
                        {t.status === "pending" ? relativeDay(t.due_date) : t.status === "done" ? `Done ${fmtDate(t.completed_at)}` : "Cancelled"}
                        {t.status === "pending" && t.due_time && <div>{fmtTime(t.due_time)}</div>}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            </TabsContent>

            <TabsContent value="history">
              <Card className="gap-0 py-0">
                <ul className="divide-y text-sm">
                  {(activity ?? []).map((a) => (
                    <li key={a.id} className="flex gap-3 px-5 py-2.5">
                      <span className="w-32 shrink-0 text-xs text-muted-foreground tabular">{fmtDateTime(a.created_at)}</span>
                      <span className="flex-1">{a.summary}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{(a.actor as unknown as { full_name: string } | null)?.full_name ?? "System"}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            </TabsContent>
          </Tabs>
        </div>

        <aside className="space-y-5">
          <Card className="gap-3">
            <CardHeader>
              <CardDescription className="flex items-center gap-1.5 text-xs font-medium tracking-wide uppercase">
                <CalendarClock className="size-3.5" /> Next step
              </CardDescription>
              {nextTask ? (
                <CardTitle className={cn("text-base", nextTask.bucket === "overdue" && "text-rose-600 dark:text-rose-400")}>
                  {nextTask.title.split(" · ")[0]}
                </CardTitle>
              ) : (
                <CardTitle className="text-base text-muted-foreground">{e.is_closed ? "Closed" : e.do_not_contact ? "Paused (do not contact)" : "Nothing scheduled"}</CardTitle>
              )}
            </CardHeader>
            {nextTask && (
              <CardContent className="text-sm text-muted-foreground">
                {relativeDay(nextTask.due_date)}
                {nextTask.due_time ? ` at ${fmtTime(nextTask.due_time)}` : ""} · {nextTask.assignee_name}
                {nextTask.description && <p className="mt-2 text-foreground">{nextTask.description}</p>}
              </CardContent>
            )}
          </Card>

          <Card className="gap-0 py-0">
            <div className="grid grid-cols-3 divide-x">
              {[
                ["Attempts", attempts],
                ["Reached", reached],
                ["No answer in a row", e.consecutive_no_response],
              ].map(([k, n]) => (
                <div key={k as string} className="px-3 py-4 text-center">
                  <div className={cn("text-xl font-semibold tabular", k === "No answer in a row" && Number(n) >= 3 && "text-rose-600")}>{n}</div>
                  <div className="text-[11px] leading-tight text-muted-foreground">{k}</div>
                </div>
              ))}
            </div>
            <div className="border-t px-5 py-3 text-xs text-muted-foreground">
              Last contacted {timeAgo(e.last_contact_at)}
              {e.preferred_contact_time && <> · prefers {e.preferred_contact_time}</>}
            </div>
            {lastTc && (
              <div className="border-t px-5 py-3">
                <div className="mb-1 text-[11px] font-medium text-muted-foreground">Latest from {lastTc.actor_name}</div>
                <p className="line-clamp-3 text-sm">{lastTc.body}</p>
              </div>
            )}
          </Card>

          {starters.length > 0 && (
            <Card className="gap-3">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Lightbulb className="size-4 text-brand" /> Conversation starters
                </CardTitle>
                <CardDescription>From the enquiry form.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {starters.map((s) => (
                  <div key={s.title} className="rounded-lg border p-3">
                    <span className={cn("mb-1 inline-block rounded px-1.5 py-0.5 text-[11px] font-medium", TONES[s.tone])}>{s.title}</span>
                    <p className="text-sm leading-snug text-muted-foreground">{s.body}</p>
                  </div>
                ))}
                {!e.form_complete && (
                  <p className="text-xs text-muted-foreground">
                    The form isn&apos;t complete yet.{" "}
                    {perms.edit && <Link href={`/enquiries/${e.id}/edit`} className="font-medium text-foreground underline-offset-2 hover:underline">Fill in the rest</Link>} for better suggestions.
                  </p>
                )}
              </CardContent>
            </Card>
          )}
        </aside>
      </div>
    </div>
  )
}
