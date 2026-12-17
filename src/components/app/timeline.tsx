"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { ArrowRight, Building2, CornerDownRight, Flag, Lock, MessagesSquare, NotebookPen, Phone, PhoneOff, ShieldCheck, UserRoundCog, XCircle } from "lucide-react"
import { toast } from "sonner"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Spinner } from "@/components/ui/spinner"
import { addNote } from "@/lib/actions/admissions"
import { fmtDate, fmtDateTime, initials } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Interest, TimelineItem } from "@/lib/types"
import { InterestBadge } from "./interest"

type Labels = { noResponse: Record<string, string>; purpose: Record<string, string>; close: Record<string, string> }

const CORRECTABLE = new Set(["follow_up", "counseling", "note", "visit"])

function meta(i: TimelineItem, l: Labels) {
  switch (i.kind) {
    case "follow_up":
      return i.outcome === "reached"
        ? { icon: Phone, tone: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400", title: `Reached by ${i.method === "whatsapp" ? "WhatsApp" : i.method === "in_person" ? "meeting" : i.method ?? "call"}` }
        : { icon: PhoneOff, tone: "bg-zinc-500/12 text-zinc-600 dark:text-zinc-400", title: `No response${i.detail ? ` · ${l.noResponse[i.detail] ?? i.detail}` : ""}` }
    case "counseling":
      return { icon: MessagesSquare, tone: "bg-violet-500/12 text-violet-700 dark:text-violet-400", title: `Counseling · ${i.detail ?? ""}` }
    case "visit":
      return { icon: Building2, tone: "bg-sky-500/12 text-sky-700 dark:text-sky-400", title: `Campus visit${i.detail ? ` · ${i.detail}` : ""}` }
    case "note":
      return { icon: NotebookPen, tone: "bg-muted text-foreground", title: "Note" }
    case "correction":
      return { icon: CornerDownRight, tone: "bg-amber-500/12 text-amber-700 dark:text-amber-400", title: "Correction" }
    case "management":
      return { icon: ShieldCheck, tone: "bg-zinc-950 text-brand dark:bg-white/10", title: "Management remark" }
    case "outcome":
      return { icon: i.outcome === "admitted" ? Flag : XCircle, tone: i.outcome === "admitted" ? "bg-emerald-500/12 text-emerald-700" : "bg-rose-500/12 text-rose-700 dark:text-rose-400", title: `Closed · ${i.outcome === "admitted" ? "Admitted" : "Not admitted"}${i.detail ? ` · ${l.close[i.detail] ?? i.detail}` : ""}` }
    case "assignment":
      return { icon: UserRoundCog, tone: "bg-muted text-muted-foreground", title: i.outcome === "telecaller" ? "Follow-ups assigned" : "Counselor assigned" }
    default:
      return { icon: NotebookPen, tone: "bg-muted", title: i.kind }
  }
}

export function Timeline({ items, enquiryId, labels, canManagement, initialRemarks }: { items: TimelineItem[]; enquiryId: string; labels: Labels; canManagement: boolean; initialRemarks: string | null }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [body, setBody] = useState("")
  const [kind, setKind] = useState<"note" | "management">("note")
  const [correcting, setCorrecting] = useState<TimelineItem | null>(null)
  const [filter, setFilter] = useState<"all" | "calls" | "counseling" | "notes">("all")

  const shown = items.filter((i) =>
    filter === "all" ? true : filter === "calls" ? i.kind === "follow_up" : filter === "counseling" ? i.kind === "counseling" || i.kind === "visit" : ["note", "correction", "management"].includes(i.kind),
  )

  function save() {
    start(async () => {
      const r = correcting ? await addNote(enquiryId, body, "correction", correcting.kind === "note" ? "note" : correcting.kind, correcting.ref_id) : await addNote(enquiryId, body, kind)
      if (!r.ok) return void toast.error(r.error)
      toast.success(correcting ? "Correction added" : "Saved")
      setBody("")
      setCorrecting(null)
      router.refresh()
    })
  }

  return (
    <div className="space-y-4">
      <Card className="gap-0 p-0">
        {correcting && (
          <div className="flex items-center justify-between gap-2 border-b bg-amber-500/8 px-4 py-2 text-xs">
            <span className="truncate">
              Correcting the {meta(correcting, labels).title.toLowerCase()} from {fmtDateTime(correcting.created_at)}. The original stays as it is.
            </span>
            <button onClick={() => setCorrecting(null)} className="shrink-0 font-medium underline-offset-2 hover:underline">Cancel</button>
          </div>
        )}
        <Textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={2}
          placeholder={correcting ? "What should it have said?" : "Add a note for the team…"}
          className="min-h-16 resize-none rounded-none border-0 px-4 pt-3 shadow-none focus-visible:ring-0"
        />
        <div className="flex items-center justify-between gap-2 px-3 pb-3">
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <Lock className="size-3" /> Notes can&apos;t be edited or deleted
          </div>
          <div className="flex items-center gap-2">
            {canManagement && !correcting && (
              <button onClick={() => setKind((k) => (k === "note" ? "management" : "note"))} className={cn("rounded-md px-2 py-1 text-xs", kind === "management" ? "bg-zinc-950 text-brand" : "text-muted-foreground hover:bg-muted")}>
                Management only
              </button>
            )}
            <Button size="sm" disabled={pending || body.trim().length < 3} onClick={save}>
              {pending && <Spinner />} {correcting ? "Add correction" : "Add note"}
            </Button>
          </div>
        </div>
      </Card>

      <div className="flex gap-1 text-xs">
        {(["all", "calls", "counseling", "notes"] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={cn("rounded-full px-3 py-1 capitalize", filter === f ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted")}>
            {f}
          </button>
        ))}
      </div>

      <ol className="relative space-y-3 before:absolute before:top-2 before:bottom-2 before:left-[19px] before:w-px before:bg-border">
        {shown.map((i) => {
          const m = meta(i, labels)
          return (
            <li key={i.kind + i.ref_id} className="relative flex gap-3">
              <span className={cn("relative z-10 grid size-10 shrink-0 place-items-center rounded-full ring-4 ring-background", m.tone)}>
                <m.icon className="size-4" />
              </span>
              <Card className="group min-w-0 flex-1 gap-2 px-4 py-3">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-sm font-medium">{m.title}</span>
                  {i.interest_level && (
                    <span className="flex items-center gap-1">
                      {i.previous_interest && i.previous_interest !== i.interest_level && (
                        <>
                          <InterestBadge level={i.previous_interest as Interest} className="opacity-60" />
                          <ArrowRight className="size-3 text-muted-foreground" />
                        </>
                      )}
                      <InterestBadge level={i.interest_level} />
                    </span>
                  )}
                  <span className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span className="grid size-5 place-items-center rounded-full bg-muted text-[9px] font-semibold">{initials(i.actor_name)}</span>
                    {i.actor_name ?? "System"} · {fmtDateTime(i.created_at)}
                  </span>
                </div>
                <p className="text-sm leading-relaxed whitespace-pre-wrap text-foreground/90">{i.body}</p>
                {(i.next_followup_date || i.purpose) && (
                  <p className="text-xs text-muted-foreground">
                    {i.purpose && <>About: {labels.purpose[i.purpose] ?? i.purpose}. </>}
                    {i.next_followup_date && <>Next follow-up {fmtDate(i.next_followup_date, { weekday: "short", day: "numeric", month: "short" })}.</>}
                  </p>
                )}
                {i.kind === "assignment" && i.detail && <p className="text-xs text-muted-foreground">Reason: {i.detail}</p>}
                {CORRECTABLE.has(i.kind) && (
                  <button
                    onClick={() => {
                      setCorrecting(i)
                      setBody("")
                      window.scrollTo({ top: 0, behavior: "smooth" })
                    }}
                    className="w-fit text-[11px] text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:text-foreground max-sm:opacity-100"
                  >
                    Add correction
                  </button>
                )}
              </Card>
            </li>
          )
        })}
        {initialRemarks && filter === "all" && (
          <li className="relative flex gap-3">
            <span className="relative z-10 grid size-10 shrink-0 place-items-center rounded-full bg-brand/15 text-amber-700 ring-4 ring-background">
              <NotebookPen className="size-4" />
            </span>
            <Card className="min-w-0 flex-1 gap-1 px-4 py-3">
              <span className="text-sm font-medium">Remarks at enquiry</span>
              <p className="text-sm whitespace-pre-wrap text-foreground/90">{initialRemarks}</p>
            </Card>
          </li>
        )}
        {shown.length === 0 && !initialRemarks && <li className="py-10 text-center text-sm text-muted-foreground">Nothing logged yet.</li>}
      </ol>
    </div>
  )
}
