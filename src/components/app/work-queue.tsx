"use client"

import { useMemo, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AnimatePresence, motion } from "motion/react"
import { CalendarClock, Check, CircleCheckBig, MessageCircle, MoreHorizontal, NotebookPen, Phone } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { completeTask, rescheduleTask } from "@/lib/actions/admissions"
import { fmtDate, fmtTime, isSunday, phoneHref, relativeDay, todayIST, whatsappHref, workingDay, addDaysISO } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { PickItem, TaskRow } from "@/lib/types"
import { FollowUpSheet, type FollowUpTarget } from "./follow-up-sheet"
import { InterestDot } from "./interest"

type Tab = "overdue" | "today" | "upcoming"

const TYPE_LABEL: Record<string, string> = {
  follow_up: "Follow-up",
  visit: "Campus visit",
  counseling: "Counseling",
  mset: "MSET",
  payment: "Payment",
  callback: "Callback",
  review: "Review",
  general: "Task",
}

export function WorkQueue({
  tasks,
  lists,
  purposeLabels,
  showAssignee = false,
  defaultTab,
  compact = false,
}: {
  tasks: TaskRow[]
  lists: { purposes: PickItem[]; noResponse: PickItem[] }
  purposeLabels: Record<string, string>
  showAssignee?: boolean
  defaultTab?: Tab
  compact?: boolean
}) {
  const groups = useMemo(() => {
    const g: Record<Tab, TaskRow[]> = { overdue: [], today: [], upcoming: [] }
    for (const t of tasks) if (t.bucket in g) g[t.bucket as Tab].push(t)
    return g
  }, [tasks])
  const [tab, setTab] = useState<Tab>(defaultTab ?? (groups.overdue.length ? "overdue" : groups.today.length ? "today" : "upcoming"))
  const [target, setTarget] = useState<FollowUpTarget | null>(null)
  const [sheet, setSheet] = useState(false)
  const [moving, setMoving] = useState<TaskRow | null>(null)
  const rows = groups[tab]

  return (
    <div>
      <div className="flex items-center gap-1 border-b px-1">
        {(["overdue", "today", "upcoming"] as Tab[]).map((k) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={cn(
              "relative -mb-px flex items-center gap-2 px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground",
              tab === k && "text-foreground",
            )}
          >
            {k === "overdue" ? "Overdue" : k === "today" ? "Today" : "Upcoming"}
            <span
              className={cn(
                "rounded-full px-1.5 py-px text-[11px] tabular",
                k === "overdue" && groups.overdue.length ? "bg-rose-500/12 text-rose-600 dark:text-rose-400" : "bg-muted text-muted-foreground",
              )}
            >
              {groups[k].length}
            </span>
            {tab === k && <motion.span layoutId="wq-tab" className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-brand" />}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="grid place-items-center gap-2 px-6 py-14 text-center">
          <div className="grid size-11 place-items-center rounded-full bg-emerald-500/10 text-emerald-600">
            <CircleCheckBig className="size-5" />
          </div>
          <p className="text-sm font-medium">{tab === "overdue" ? "Nothing overdue. Nicely done." : tab === "today" ? "Nothing left for today." : "Nothing scheduled ahead yet."}</p>
          <p className="text-xs text-muted-foreground">New follow-ups appear here as soon as they&apos;re scheduled.</p>
        </div>
      ) : (
        <ul className="divide-y">
          <AnimatePresence initial={false}>
            {(compact ? rows.slice(0, 8) : rows).map((t, i) => (
              <motion.li
                key={t.id}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0, transition: { delay: Math.min(i, 8) * 0.025 } }}
                exit={{ opacity: 0, height: 0 }}
                className="group flex items-center gap-3 px-3 py-3 sm:px-4"
              >
                <div className="relative grid size-9 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold">
                  {t.student_name ? t.student_name.split(" ").map((p) => p[0]).slice(0, 2).join("") : <CalendarClock className="size-4" />}
                  <InterestDot level={t.interest_level} className="absolute -right-0.5 -bottom-0.5 size-2.5 ring-2 ring-card" />
                </div>
                <div className="grid min-w-0 flex-1 gap-0.5">
                  {t.enquiry_id ? (
                    <Link href={`/enquiries/${t.enquiry_id}`} className="truncate text-sm font-medium hover:underline">
                      {t.student_name}
                      <span className="ml-2 font-normal text-muted-foreground">{[t.course_code, t.admission_class && `Class ${t.admission_class}`].filter(Boolean).join(" · ")}</span>
                    </Link>
                  ) : (
                    <span className="truncate text-sm font-medium">{t.title}</span>
                  )}
                  <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                    <span className="truncate">
                      {t.enquiry_id ? (t.purpose ? purposeLabels[t.purpose] ?? t.purpose : TYPE_LABEL[t.task_type]) : TYPE_LABEL[t.task_type]}
                      {t.description ? ` · ${t.description}` : ""}
                    </span>
                    {(t.consecutive_no_response ?? 0) > 0 && (
                      <Badge variant="outline" className="h-4 shrink-0 px-1 text-[10px] text-rose-600 dark:text-rose-400">
                        {t.consecutive_no_response}× no answer
                      </Badge>
                    )}
                    {showAssignee && t.assignee_name && <span className="shrink-0">· {t.assignee_name}</span>}
                  </div>
                </div>
                <div className="hidden text-right text-xs sm:block">
                  <div className={cn("font-medium tabular", t.bucket === "overdue" && "text-rose-600 dark:text-rose-400")}>
                    {t.bucket === "today" ? (fmtTime(t.due_time) ?? "Today") : relativeDay(t.due_date)}
                  </div>
                  {t.bucket !== "today" && t.due_time && <div className="text-muted-foreground">{fmtTime(t.due_time)}</div>}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {t.mobile1 && (
                    <Button asChild variant="ghost" size="icon" className="size-8 text-muted-foreground" aria-label="Call parent">
                      <a href={phoneHref(t.mobile1)}>
                        <Phone className="size-4" />
                      </a>
                    </Button>
                  )}
                  {t.enquiry_id && ["follow_up", "callback"].includes(t.task_type) ? (
                    <Button
                      size="sm"
                      className="h-8"
                      disabled={!!t.do_not_contact}
                      onClick={() => {
                        setTarget({
                          id: t.enquiry_id!,
                          student_name: t.student_name ?? "",
                          enquiry_no: t.enquiry_no ?? "",
                          parent_name: t.parent_name,
                          mobile1: t.mobile1 ?? "",
                          interest_level: t.interest_level,
                          consecutive_no_response: t.consecutive_no_response,
                          purpose: t.purpose,
                          taskId: t.id,
                        })
                        setSheet(true)
                      }}
                    >
                      <NotebookPen /> Log
                    </Button>
                  ) : (
                    <DoneButton task={t} />
                  )}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" aria-label="More">
                        <MoreHorizontal className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => setMoving(t)}>
                        <CalendarClock /> Reschedule
                      </DropdownMenuItem>
                      {t.mobile1 && (
                        <DropdownMenuItem asChild>
                          <a href={whatsappHref(t.mobile1)} target="_blank" rel="noreferrer">
                            <MessageCircle /> WhatsApp parent
                          </a>
                        </DropdownMenuItem>
                      )}
                      {t.enquiry_id && (
                        <DropdownMenuItem asChild>
                          <Link href={`/enquiries/${t.enquiry_id}`}>Open profile</Link>
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
      {compact && rows.length > 8 && (
        <div className="border-t px-4 py-2.5 text-center">
          <Link href="/tasks" className="text-xs font-medium text-muted-foreground hover:text-foreground">
            View all {rows.length}
          </Link>
        </div>
      )}
      <FollowUpSheet open={sheet} onOpenChange={setSheet} target={target} lists={lists} />
      <RescheduleDialog task={moving} onClose={() => setMoving(null)} />
    </div>
  )
}

function DoneButton({ task }: { task: TaskRow }) {
  const [pending, start] = useTransition()
  const router = useRouter()
  return (
    <Button
      size="sm"
      variant="outline"
      className="h-8"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await completeTask(task.id)
          if (!r.ok) toast.error(r.error)
          else {
            toast.success("Marked done")
            router.refresh()
          }
        })
      }
    >
      <Check /> Done
    </Button>
  )
}

export function RescheduleDialog({ task, onClose }: { task: TaskRow | null; onClose: () => void }) {
  const [date, setDate] = useState("")
  const [time, setTime] = useState("")
  const [reason, setReason] = useState("")
  const [pending, start] = useTransition()
  const router = useRouter()
  return (
    <Dialog open={!!task} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Reschedule</DialogTitle>
        </DialogHeader>
        <p className="-mt-2 text-sm text-muted-foreground">{task?.title}</p>
        <div className="grid gap-3">
          <div className="flex flex-wrap gap-2">
            {[1, 2, 7].map((n) => {
              const d = workingDay(addDaysISO(todayIST(), n))
              return (
                <button key={n} type="button" onClick={() => setDate(d)} className={cn("rounded-lg border px-2.5 py-1.5 text-xs", date === d && "border-foreground bg-foreground text-background")}>
                  {fmtDate(d, { weekday: "short", day: "numeric", month: "short" })}
                </button>
              )
            })}
          </div>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <Input type="date" min={todayIST()} value={date} onChange={(e) => setDate(e.target.value && isSunday(e.target.value) ? workingDay(e.target.value) : e.target.value)} />
            <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="w-28" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="rs-reason">Reason</Label>
            <Input id="rs-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Parent travelling till Monday" />
          </div>
        </div>
        <DialogFooter>
          <Button
            disabled={!date || reason.trim().length < 3 || pending}
            onClick={() =>
              start(async () => {
                const r = await rescheduleTask(task!.id, date, time || null, reason)
                if (!r.ok) return void toast.error(r.error)
                toast.success("Rescheduled")
                setDate("")
                setReason("")
                onClose()
                router.refresh()
              })
            }
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
