"use client"

import { DatePicker } from "@/components/ui/date-picker"
import { useEffect, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Ban, CalendarPlus, Check, ChevronDown, Flag, Footprints, Headset, MessagesSquare, NotebookPen, Pencil, PhoneForwarded,
  RotateCcw, Shuffle, UserCheck, XCircle,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Spinner } from "@/components/ui/spinner"
import {
  assignCounselor, closeEnquiry, createTask, flagEnquiry, recordVisit, reopenEnquiry, requestCounselorCallback, setDoNotContact,
  setFollowupOwner, setStage,
} from "@/lib/actions/admissions"
import { ROLE_LABEL, STAGES, addDaysISO, todayIST, workingDay } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { EnquiryRow, PickItem, RoleCode, TaskRow } from "@/lib/types"
import { FollowUpSheet } from "./follow-up-sheet"
import { CounselingSheet } from "./counseling-sheet"

type StaffOpt = { id: string; full_name: string; roles: RoleCode[]; pending: number; overdue: number }
type Mode = null | "visit" | "counselor" | "owner" | "task" | "callback" | "stage" | "flag" | "dnc" | "undnc" | "close" | "reopen"

export function EnquiryActions({
  enquiry: e,
  perms,
  staff,
  lists,
  pendingConcerns,
  nextTask,
  autoOpenLog,
}: {
  enquiry: EnquiryRow
  perms: Record<string, boolean>
  staff: StaffOpt[]
  lists: { purposes: PickItem[]; noResponse: PickItem[]; concern: PickItem[]; closeReason: PickItem[] }
  pendingConcerns: { id: string; category: string; description: string }[]
  nextTask: TaskRow | null
  autoOpenLog?: boolean
}) {
  const [logOpen, setLogOpen] = useState(false)
  const [counselOpen, setCounselOpen] = useState(false)
  const [mode, setMode] = useState<Mode>(null)
  const closed = e.is_closed

  useEffect(() => {
    if (autoOpenLog && perms.log && !closed && !e.do_not_contact) setLogOpen(true)
  }, [autoOpenLog, perms.log, closed, e.do_not_contact])

  return (
    <div className="flex flex-wrap items-center gap-2 lg:justify-end">
      {!closed && perms.log && !e.do_not_contact && (
        <Button onClick={() => setLogOpen(true)} className="h-9">
          <NotebookPen /> Log follow-up
        </Button>
      )}
      {!closed && perms.counsel && (
        <Button variant="outline" onClick={() => setCounselOpen(true)} className="h-9">
          <MessagesSquare /> Counseling
        </Button>
      )}
      {closed && perms.close && (
        <Button variant="outline" onClick={() => setMode("reopen")} className="h-9">
          <RotateCcw /> Reopen
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className="h-9">
            More <ChevronDown className="opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          {perms.edit && (
            <DropdownMenuItem asChild>
              <Link href={`/enquiries/${e.id}/edit`}>
                <Pencil /> Edit details
              </Link>
            </DropdownMenuItem>
          )}
          {!closed && perms.visit && (
            <DropdownMenuItem onClick={() => setMode("visit")}>
              <Footprints /> Record campus visit
            </DropdownMenuItem>
          )}
          {!closed && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-xs text-muted-foreground">People</DropdownMenuLabel>
              {perms.assignCounselor && (
                <DropdownMenuItem onClick={() => setMode("counselor")}>
                  <UserCheck /> {e.counselor_id ? "Reassign counselor" : "Assign counselor"}
                </DropdownMenuItem>
              )}
              {perms.followupOwner && (
                <DropdownMenuItem onClick={() => setMode("owner")}>
                  <Headset /> Who follows up
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={() => setMode("task")}>
                <CalendarPlus /> Schedule a task
              </DropdownMenuItem>
              {e.counselor_id && !perms.counsel && (
                <DropdownMenuItem onClick={() => setMode("callback")}>
                  <PhoneForwarded /> Book time with counselor
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              {perms.stage && (
                <DropdownMenuItem onClick={() => setMode("stage")}>
                  <Shuffle /> Change stage
                </DropdownMenuItem>
              )}
              {perms.flag && (
                <DropdownMenuItem onClick={() => setMode("flag")}>
                  <Flag /> Flag for attention
                </DropdownMenuItem>
              )}
              {perms.dnc && !e.do_not_contact && (
                <DropdownMenuItem onClick={() => setMode("dnc")}>
                  <Ban /> Do not contact
                </DropdownMenuItem>
              )}
              {perms.liftDnc && e.do_not_contact && (
                <DropdownMenuItem onClick={() => setMode("undnc")}>
                  <Check /> Lift do not contact
                </DropdownMenuItem>
              )}
              {perms.close && (
                <DropdownMenuItem variant="destructive" onClick={() => setMode("close")}>
                  <XCircle /> Close as not admitted
                </DropdownMenuItem>
              )}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <FollowUpSheet
        open={logOpen}
        onOpenChange={setLogOpen}
        target={{
          id: e.id,
          student_name: e.student_name,
          enquiry_no: e.enquiry_no,
          parent_name: e.parent_name,
          mobile1: e.mobile1,
          interest_level: e.interest_level,
          consecutive_no_response: e.consecutive_no_response,
          purpose: nextTask?.purpose ?? null,
          taskId: nextTask?.task_type === "follow_up" ? nextTask.id : null,
          stage: e.stage,
        }}
        lists={{ purposes: lists.purposes, noResponse: lists.noResponse }}
      />
      <CounselingSheet open={counselOpen} onOpenChange={setCounselOpen} enquiry={e} purposes={lists.purposes} concernCategories={lists.concern} pendingConcerns={pendingConcerns} />
      <ActionDialog mode={mode} onClose={() => setMode(null)} e={e} staff={staff} lists={lists} />
    </div>
  )
}

function DateQuick({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const opts = [0, 1, 2, 7].map((n) => workingDay(addDaysISO(todayIST(), n)))
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-1.5">
        {[...new Set(opts)].map((d, i) => (
          <button key={d} type="button" onClick={() => onChange(d)} className={cn("rounded-lg border px-2.5 py-1.5 text-xs", value === d && "border-foreground bg-foreground text-background")}>
            {i === 0 && d === todayIST() ? "Today" : new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short" }).format(new Date(d + "T00:00:00+05:30"))}
          </button>
        ))}
      </div>
      <DatePicker value={value} onChange={onChange} min={todayIST()} noSundays quick={false} placeholder="Or pick another date" />
    </div>
  )
}

function StaffChoice({ staff, value, onChange, allowNone }: { staff: StaffOpt[]; value: string; onChange: (v: string) => void; allowNone?: string }) {
  return (
    <div className="grid max-h-72 gap-1.5 overflow-y-auto">
      {allowNone && (
        <button type="button" onClick={() => onChange("")} className={cn("flex items-center gap-3 rounded-xl border p-3 text-left text-sm", value === "" && "border-foreground ring-1 ring-foreground")}>
          <UserCheck className="size-4" /> {allowNone}
        </button>
      )}
      {staff.map((s) => (
        <button key={s.id} type="button" onClick={() => onChange(s.id)} className={cn("flex items-center gap-3 rounded-xl border p-3 text-left", value === s.id && "border-foreground ring-1 ring-foreground")}>
          <div className="grid size-8 place-items-center rounded-full bg-muted text-[11px] font-semibold">{s.full_name.split(" ").map((p) => p[0]).slice(0, 2).join("")}</div>
          <div className="grid flex-1">
            <span className="text-sm font-medium">{s.full_name}</span>
            <span className="text-xs text-muted-foreground">
              {s.roles.map((r) => ROLE_LABEL[r]).join(" + ")} · {s.pending} open{s.overdue ? ` · ${s.overdue} overdue` : ""}
            </span>
          </div>
        </button>
      ))}
      {staff.length === 0 && <p className="text-sm text-muted-foreground">Nobody at this campus has that role yet.</p>}
    </div>
  )
}

function ActionDialog({ mode, onClose, e, staff, lists }: { mode: Mode; onClose: () => void; e: EnquiryRow; staff: StaffOpt[]; lists: { purposes: PickItem[]; closeReason: PickItem[] } }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [f, setF] = useState<Record<string, string>>({})
  const set = (k: string) => (v: string) => setF((s) => ({ ...s, [k]: v }))

  useEffect(() => {
    setF(mode === "owner" ? { who: e.telecaller_id ?? "" } : mode === "task" ? { type: "follow_up", assignee: e.telecaller_id ?? e.counselor_id ?? "" } : mode === "stage" ? { stage: e.stage } : {})
  }, [mode, e])

  const counselors = staff.filter((s) => s.roles.includes("counselor"))
  const telecallers = staff.filter((s) => s.roles.includes("telecaller"))

  const cfg: Record<Exclude<Mode, null>, { title: string; desc?: string; ok: boolean; run: () => Promise<{ ok: boolean; error?: string }>; label?: string; danger?: boolean; body: React.ReactNode }> = {
    visit: {
      title: "Record campus visit",
      desc: "The counselor is notified that the family is here.",
      ok: true,
      run: () => recordVisit(e.id, f.notes ?? "", f.visitors ?? ""),
      body: (
        <>
          <Field label="Who came"><Input value={f.visitors ?? ""} onChange={(ev) => set("visitors")(ev.target.value)} placeholder="e.g. Father and student" /></Field>
          <Field label="Notes"><Textarea value={f.notes ?? ""} onChange={(ev) => set("notes")(ev.target.value)} rows={3} placeholder="Anything worth knowing" /></Field>
        </>
      ),
    },
    counselor: {
      title: e.counselor_id ? "Reassign counselor" : "Assign counselor",
      desc: e.counselor_id ? "The new counselor sees the full history. Their pending work moves with the enquiry." : "The counselor owns this enquiry until admission or closure.",
      ok: !!f.counselor && (!e.counselor_id || (f.reason ?? "").trim().length >= 3),
      run: () => assignCounselor(e.id, f.counselor, f.reason),
      body: (
        <>
          <StaffChoice staff={counselors.filter((s) => s.id !== e.counselor_id)} value={f.counselor ?? ""} onChange={set("counselor")} />
          {e.counselor_id && <Field label="Reason"><Input value={f.reason ?? ""} onChange={(ev) => set("reason")(ev.target.value)} placeholder="e.g. Workload balancing" /></Field>}
        </>
      ),
    },
    owner: {
      title: "Who follows up with this family?",
      desc: "Pick a telecaller to handle all future follow-ups, or keep them with the counselor. Admission ownership stays with the counselor.",
      ok: (f.who ?? "") !== (e.telecaller_id ?? "") && (f.who !== "" || !!e.counselor_id),
      run: () => setFollowupOwner(e.id, f.who || null, f.reason),
      body: (
        <>
          <StaffChoice staff={telecallers} value={f.who ?? ""} onChange={set("who")} allowNone={e.counselor_id ? `Counselor handles it personally (${e.counselor_name})` : undefined} />
          <Field label="Note (optional)"><Input value={f.reason ?? ""} onChange={(ev) => set("reason")(ev.target.value)} /></Field>
        </>
      ),
    },
    task: {
      title: "Schedule a task",
      ok: !!f.assignee && !!f.date && (f.type === "follow_up" || (f.title ?? "").trim().length >= 3),
      run: () =>
        createTask({
          enquiry_id: e.id,
          assigned_to: f.assignee,
          task_type: f.type,
          purpose: f.purpose || null,
          title: f.type === "follow_up" ? "Follow-up" : f.title,
          description: f.description || null,
          due_date: f.date,
          due_time: f.time || null,
          priority: f.priority || "normal",
        }),
      body: (
        <>
          <Field label="Type">
            <NativeSelect value={f.type ?? "follow_up"} onChange={(ev) => set("type")(ev.target.value)} className="w-full">
              <NativeSelectOption value="follow_up">Follow-up call (replaces the current one)</NativeSelectOption>
              <NativeSelectOption value="visit">Campus visit</NativeSelectOption>
              <NativeSelectOption value="counseling">Counseling appointment</NativeSelectOption>
              <NativeSelectOption value="general">Other task</NativeSelectOption>
            </NativeSelect>
          </Field>
          {f.type === "follow_up" ? (
            <Field label="Purpose">
              <NativeSelect value={f.purpose ?? ""} onChange={(ev) => set("purpose")(ev.target.value)} className="w-full">
                <NativeSelectOption value="">Choose…</NativeSelectOption>
                {lists.purposes.map((p) => <NativeSelectOption key={p.code} value={p.code}>{p.label}</NativeSelectOption>)}
              </NativeSelect>
            </Field>
          ) : (
            <Field label="Title"><Input value={f.title ?? ""} onChange={(ev) => set("title")(ev.target.value)} placeholder="e.g. Receive parents at reception" /></Field>
          )}
          <Field label="Assign to">
            <NativeSelect value={f.assignee ?? ""} onChange={(ev) => set("assignee")(ev.target.value)} className="w-full">
              <NativeSelectOption value="">Choose…</NativeSelectOption>
              {staff.map((s) => <NativeSelectOption key={s.id} value={s.id}>{s.full_name} ({s.roles.map((r) => ROLE_LABEL[r]).join(" + ")})</NativeSelectOption>)}
            </NativeSelect>
          </Field>
          <Field label="When"><DateQuick value={f.date ?? ""} onChange={set("date")} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Time"><Input type="time" value={f.time ?? ""} onChange={(ev) => set("time")(ev.target.value)} /></Field>
            <Field label="Priority">
              <NativeSelect value={f.priority ?? "normal"} onChange={(ev) => set("priority")(ev.target.value)} className="w-full">
                <NativeSelectOption value="normal">Normal</NativeSelectOption>
                <NativeSelectOption value="high">High</NativeSelectOption>
                <NativeSelectOption value="urgent">Urgent</NativeSelectOption>
              </NativeSelect>
            </Field>
          </div>
          <Field label="Instructions"><Textarea value={f.description ?? ""} onChange={(ev) => set("description")(ev.target.value)} rows={2} /></Field>
        </>
      ),
    },
    callback: {
      title: "Book time with the counselor",
      desc: `Puts an appointment on ${e.counselor_name}'s dashboard with your note.`,
      ok: !!f.date && (f.note ?? "").trim().length >= 3,
      run: () => requestCounselorCallback(e.id, f.date, f.time || null, f.note, (f.kind as "counseling" | "callback") || "counseling"),
      body: (
        <>
          <div className="flex gap-2">
            {[
              { v: "counseling", l: "Counseling appointment" },
              { v: "callback", l: "Counselor call-back" },
            ].map((o) => (
              <button key={o.v} type="button" onClick={() => set("kind")(o.v)} className={cn("flex-1 rounded-lg border px-3 py-2 text-sm", (f.kind ?? "counseling") === o.v && "border-foreground bg-foreground text-background")}>
                {o.l}
              </button>
            ))}
          </div>
          <Field label="When"><DateQuick value={f.date ?? ""} onChange={set("date")} /></Field>
          <Field label="Time"><Input type="time" value={f.time ?? ""} onChange={(ev) => set("time")(ev.target.value)} /></Field>
          <Field label="Parent's request"><Textarea value={f.note ?? ""} onChange={(ev) => set("note")(ev.target.value)} rows={3} placeholder="e.g. Wants to discuss scholarship and final fees" /></Field>
        </>
      ),
    },
    stage: {
      title: "Change stage",
      desc: "Stages can be skipped or revisited. The change is recorded.",
      ok: !!f.stage && f.stage !== e.stage && (f.remarks ?? "").trim().length >= 3,
      run: () => setStage(e.id, f.stage, f.remarks),
      body: (
        <>
          <div className="grid grid-cols-2 gap-2">
            {STAGES.filter((s) => !["admitted", "not_admitted"].includes(s.code)).map((s) => (
              <button key={s.code} type="button" onClick={() => set("stage")(s.code)} className={cn("rounded-lg border px-3 py-2 text-sm", f.stage === s.code && "border-foreground bg-foreground text-background")}>
                {s.label}
              </button>
            ))}
          </div>
          <Field label="Remark"><Input value={f.remarks ?? ""} onChange={(ev) => set("remarks")(ev.target.value)} /></Field>
        </>
      ),
    },
    flag: {
      title: "Flag for attention",
      desc: "Shows on the Center Head's flag list. If it stays open for 3 working days it goes to the Director.",
      ok: (f.reason ?? "").trim().length >= 3,
      run: () => flagEnquiry(e.id, f.reason),
      body: <Field label="Why"><Textarea value={f.reason ?? ""} onChange={(ev) => set("reason")(ev.target.value)} rows={3} /></Field>,
    },
    dnc: {
      title: "Do not contact",
      desc: "Stops all follow-up calls. The counselor gets a task to review.",
      ok: (f.reason ?? "").trim().length >= 3,
      danger: true,
      run: () => setDoNotContact(e.id, true, f.reason),
      body: <Field label="What did the parent say?"><Textarea value={f.reason ?? ""} onChange={(ev) => set("reason")(ev.target.value)} rows={3} /></Field>,
    },
    undnc: {
      title: "Lift do not contact",
      ok: (f.reason ?? "").trim().length >= 3 && !!f.date,
      run: () => setDoNotContact(e.id, false, f.reason, f.date),
      body: (
        <>
          <Field label="Why"><Input value={f.reason ?? ""} onChange={(ev) => set("reason")(ev.target.value)} placeholder="e.g. Parent called back and wants details" /></Field>
          <Field label="Next follow-up"><DateQuick value={f.date ?? ""} onChange={set("date")} /></Field>
        </>
      ),
    },
    close: {
      title: "Close as not admitted",
      desc: "All pending tasks stop. The enquiry can be reopened later with its full history.",
      ok: !!f.reason && (f.remarks ?? "").trim().length >= 3 && (f.reason !== "competitor" || !!f.competitor?.trim()),
      danger: true,
      label: "Close enquiry",
      run: () => closeEnquiry({ enquiry_id: e.id, primary_reason: f.reason, competitor: f.competitor, retention_efforts: f.efforts, remarks: f.remarks }),
      body: (
        <>
          <Field label="Main reason">
            <div className="flex flex-wrap gap-1.5">
              {lists.closeReason.map((r) => (
                <button key={r.code} type="button" onClick={() => set("reason")(r.code)} className={cn("rounded-full border px-3 py-1.5 text-xs", f.reason === r.code && "border-foreground bg-foreground text-background")}>
                  {r.label}
                </button>
              ))}
            </div>
          </Field>
          {f.reason === "competitor" && <Field label="Which institute?"><Input value={f.competitor ?? ""} onChange={(ev) => set("competitor")(ev.target.value)} /></Field>}
          <Field label="What we tried"><Input value={f.efforts ?? ""} onChange={(ev) => set("efforts")(ev.target.value)} placeholder="e.g. Offered scholarship review, second counseling" /></Field>
          <Field label="Remarks"><Textarea value={f.remarks ?? ""} onChange={(ev) => set("remarks")(ev.target.value)} rows={3} /></Field>
        </>
      ),
    },
    reopen: {
      title: "Reopen enquiry",
      desc: "The family is back. Previous history and the closure reason stay on record.",
      ok: (f.remarks ?? "").trim().length >= 3 && !!f.date,
      run: () => reopenEnquiry(e.id, f.remarks, f.date),
      body: (
        <>
          <Field label="Why is it being reopened?"><Textarea value={f.remarks ?? ""} onChange={(ev) => set("remarks")(ev.target.value)} rows={3} /></Field>
          <Field label="Next follow-up"><DateQuick value={f.date ?? ""} onChange={set("date")} /></Field>
        </>
      ),
    },
  }

  const c = mode ? cfg[mode] : null
  return (
    <Dialog open={!!mode} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-md">
        {c && (
          <>
            <DialogHeader>
              <DialogTitle>{c.title}</DialogTitle>
              {c.desc && <DialogDescription>{c.desc}</DialogDescription>}
            </DialogHeader>
            <div className="grid gap-4">{c.body}</div>
            <DialogFooter>
              <Button variant="ghost" onClick={onClose}>Cancel</Button>
              <Button
                variant={c.danger ? "destructive" : "default"}
                disabled={!c.ok || pending}
                onClick={() =>
                  start(async () => {
                    const r = await c.run()
                    if (!r.ok) return void toast.error(r.error)
                    toast.success("Saved")
                    onClose()
                    router.refresh()
                  })
                }
              >
                {pending && <Spinner />} {c.label ?? "Save"}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  )
}
