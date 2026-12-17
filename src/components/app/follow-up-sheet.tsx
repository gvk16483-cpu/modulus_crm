"use client"

import { useEffect, useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Check, ChevronDown, Lock, MessageCircle, Phone, PhoneOff, UserRound, Video } from "lucide-react"
import { toast } from "sonner"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Spinner } from "@/components/ui/spinner"
import { logFollowUp } from "@/lib/actions/admissions"
import { INTEREST, addDaysISO, fmtDate, prettyPhone, todayIST, workingDay } from "@/lib/format"
import { useIsMobile } from "@/hooks/use-mobile"
import { cn } from "@/lib/utils"
import type { Interest, PickItem, Stage } from "@/lib/types"
import { NEXT_PURPOSES } from "@/lib/next-purposes"
import { DatePicker } from "@/components/ui/date-picker"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { InterestBadge } from "./interest"

export type FollowUpTarget = {
  id: string
  student_name: string
  enquiry_no: string
  parent_name: string | null
  mobile1: string
  interest_level: Interest | null
  consecutive_no_response?: number | null
  purpose?: string | null
  taskId?: string | null
  stage?: Stage | null
}

const METHODS = [
  { v: "call", label: "Call", icon: Phone },
  { v: "whatsapp", label: "WhatsApp", icon: MessageCircle },
  { v: "in_person", label: "In person", icon: UserRound },
  { v: "video", label: "Video", icon: Video },
] as const

const PICKED: Record<Interest, string> = {
  interested: "border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  undecided: "border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  not_interested: "border-rose-500 bg-rose-500/10 text-rose-700 dark:text-rose-400",
}

const QUICK_NR = ["Called, no answer.", "Phone switched off.", "Busy, asked to call later.", "Call got disconnected."]

function nextDates() {
  const t = todayIST()
  const make = (n: number) => workingDay(addDaysISO(t, n))
  const list = [
    { label: "Tomorrow", d: make(1) },
    { label: "In 2 days", d: make(2) },
    { label: "In 3 days", d: make(3) },
    { label: "Next week", d: make(7) },
  ]
  return list.filter((x, i) => list.findIndex((y) => y.d === x.d) === i)
}

export function FollowUpSheet({
  open,
  onOpenChange,
  target,
  lists,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  target: FollowUpTarget | null
  lists: { purposes: PickItem[]; noResponse: PickItem[] }
}) {
  const isMobile = useIsMobile()
  const router = useRouter()
  const [pending, start] = useTransition()
  const [method, setMethod] = useState<string>("call")
  const [outcome, setOutcome] = useState<"reached" | "no_response" | null>(null)
  const [interest, setInterest] = useState<Interest | null>(null)
  const [reason, setReason] = useState<string>("")
  const [remarks, setRemarks] = useState("")
  const [nextDate, setNextDate] = useState<string>("")
  const [nextTime, setNextTime] = useState("")
  const [nextPurpose, setNextPurpose] = useState("")
  const [nextAction, setNextAction] = useState("")
  const [more, setMore] = useState(false)
  const [dnc, setDnc] = useState(false)
  const dates = useMemo(nextDates, [])

  useEffect(() => {
    if (open) {
      setMethod("call")
      setOutcome(null)
      setInterest(null)
      setReason("")
      setRemarks("")
      setNextDate("")
      setNextTime("")
      setNextPurpose((target?.stage && NEXT_PURPOSES[target.stage]?.[0]) || target?.purpose || "")
      setNextAction("")
      setMore(false)
      setDnc(false)
    }
  }, [open, target])

  useEffect(() => {
    // Sensible default for the next call
    if (outcome === "no_response" && !nextDate) setNextDate(dates[0].d)
  }, [outcome, nextDate, dates])

  if (!target) return null
  const attempts = (target.consecutive_no_response ?? 0) + (outcome === "no_response" ? 1 : 0)
  const ready = outcome && remarks.trim().length >= 3 && (outcome === "reached" ? !!interest : !!reason) && (dnc || !!nextDate)

  function submit() {
    if (!target) return
    start(async () => {
      const res = await logFollowUp({
        enquiry_id: target.id,
        task_id: target.taskId ?? null,
        method,
        outcome,
        interest_level: outcome === "reached" ? interest : null,
        no_response_reason: outcome === "no_response" ? reason : null,
        purpose: target.purpose ?? null,
        remarks,
        next_followup_date: dnc ? null : nextDate,
        next_followup_time: nextTime || null,
        next_purpose: nextPurpose || target.purpose || null,
        next_action: nextAction || null,
        do_not_contact: dnc,
      })
      if (!res.ok) {
        toast.error(res.error)
        return
      }
      toast.success(dnc ? "Saved. Calls stopped and the counselor was told." : `Saved. Next follow-up ${fmtDate(nextDate, { weekday: "short", day: "numeric", month: "short" })}`)
      onOpenChange(false)
      router.refresh()
    })
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={isMobile ? "bottom" : "right"}
        className={cn("flex flex-col gap-0 p-0", isMobile ? "max-h-[94svh] rounded-t-2xl" : "w-full sm:max-w-[460px]")}
      >
        <SheetHeader className="border-b px-5 pt-5 pb-4">
          <SheetTitle className="text-lg">Log follow-up</SheetTitle>
          <SheetDescription className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium text-foreground">{target.student_name}</span>
            <span className="font-mono text-xs">{target.enquiry_no}</span>
            <a href={`tel:+91${target.mobile1.replace(/\D/g, "").slice(-10)}`} className="text-xs underline-offset-2 hover:underline">
              {target.parent_name ?? "Parent"} · {prettyPhone(target.mobile1)}
            </a>
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-muted p-1">
            {METHODS.map((m) => (
              <button
                key={m.v}
                type="button"
                onClick={() => setMethod(m.v)}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium text-muted-foreground transition-all",
                  method === m.v && "bg-background text-foreground shadow-sm",
                )}
              >
                <m.icon className="size-3.5" /> <span className="hidden min-[380px]:inline">{m.label}</span>
              </button>
            ))}
          </div>

          <section className="space-y-2.5">
            <Label className="text-xs tracking-wide text-muted-foreground uppercase">Was the parent reached?</Label>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { v: "reached", label: "Reached", icon: Phone, on: "border-emerald-500/60 bg-emerald-500/8 text-emerald-700 dark:text-emerald-400" },
                  { v: "no_response", label: "No response", icon: PhoneOff, on: "border-zinc-500/50 bg-zinc-500/8" },
                ] as const
              ).map((o) => (
                <button
                  key={o.v}
                  type="button"
                  onClick={() => setOutcome(o.v)}
                  className={cn(
                    "flex h-14 items-center justify-center gap-2 rounded-xl border-2 text-sm font-medium transition-all active:scale-[0.98]",
                    outcome === o.v ? o.on : "border-border hover:border-foreground/20",
                  )}
                >
                  <o.icon className="size-4" /> {o.label}
                </button>
              ))}
            </div>
          </section>

          {outcome === "reached" && (
            <section className="space-y-2.5 animate-in fade-in slide-in-from-top-1">
              <Label className="text-xs tracking-wide text-muted-foreground uppercase">Parent&apos;s interest now</Label>
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(INTEREST) as Interest[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setInterest(k)}
                    className={cn(
                      "flex flex-col items-center gap-1.5 rounded-xl border-2 px-2 py-3 text-xs font-medium transition-all active:scale-[0.98]",
                      interest === k ? PICKED[k] : "border-border hover:border-foreground/20",
                    )}
                  >
                    <span className={cn("size-2.5 rounded-full", INTEREST[k].dot)} />
                    {INTEREST[k].label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Before this call: <InterestBadge level={target.interest_level} className="ml-1" />. Your choice is saved permanently in the history.
              </p>
            </section>
          )}

          {outcome === "no_response" && (
            <section className="space-y-2.5 animate-in fade-in slide-in-from-top-1">
              <Label className="text-xs tracking-wide text-muted-foreground uppercase">What happened?</Label>
              <div className="flex flex-wrap gap-2">
                {lists.noResponse.map((r) => (
                  <button
                    key={r.code}
                    type="button"
                    onClick={() => setReason(r.code)}
                    className={cn("rounded-full border px-3 py-1.5 text-xs transition-all", reason === r.code ? "border-foreground bg-foreground text-background" : "hover:border-foreground/30")}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Interest stays <InterestBadge level={target.interest_level} className="mx-0.5" />.{" "}
                {attempts >= 3 ? (
                  <span className="font-medium text-rose-600 dark:text-rose-400">This is attempt {attempts} in a row, so it will be flagged to the Center Head.</span>
                ) : (
                  <>Attempt {attempts} in a row.</>
                )}
              </p>
            </section>
          )}

          {outcome && (
            <section className="space-y-2.5 animate-in fade-in">
              <div className="flex items-center justify-between">
                <Label htmlFor="remarks" className="text-xs tracking-wide text-muted-foreground uppercase">
                  Remarks <span className="text-rose-500">*</span>
                </Label>
                <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Lock className="size-3" /> Permanent once saved
                </span>
              </div>
              {outcome === "no_response" && (
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_NR.map((q) => (
                    <button key={q} type="button" onClick={() => setRemarks(q)} className="rounded-md bg-muted px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground">
                      {q}
                    </button>
                  ))}
                </div>
              )}
              <Textarea
                id="remarks"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                rows={4}
                placeholder={outcome === "reached" ? "What did the parent say? Concerns, commitments, what you promised…" : "e.g. Called twice, no answer."}
                className="resize-none text-[15px]"
              />
            </section>
          )}

          {outcome && !dnc && (
            <section className="space-y-2.5 animate-in fade-in">
              <Label className="text-xs tracking-wide text-muted-foreground uppercase">
                Next follow-up <span className="text-rose-500">*</span>
              </Label>
              <div className="flex flex-wrap gap-2">
                {dates.map((d) => (
                  <button
                    key={d.d}
                    type="button"
                    onClick={() => setNextDate(d.d)}
                    className={cn("rounded-lg border px-3 py-2 text-left text-xs transition-all", nextDate === d.d ? "border-foreground bg-foreground text-background" : "hover:border-foreground/30")}
                  >
                    <div className="font-medium">{d.label}</div>
                    <div className="opacity-70">{fmtDate(d.d, { weekday: "short", day: "numeric", month: "short" })}</div>
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <DatePicker value={nextDate} onChange={setNextDate} min={todayIST()} noSundays quick={false} placeholder="Or pick another date" aria-label="Next follow-up date" />
                <Input type="time" value={nextTime} onChange={(e) => setNextTime(e.target.value)} className="h-10 w-32" aria-label="Preferred time" />
              </div>
              <PurposePicker value={nextPurpose} onChange={setNextPurpose} stage={target.stage ?? null} purposes={lists.purposes} />
            </section>
          )}

          {outcome && (
            <section>
              <button type="button" onClick={() => setMore((m) => !m)} className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
                <ChevronDown className={cn("size-3.5 transition-transform", more && "rotate-180")} /> More options
              </button>
              {more && (
                <div className="mt-3 space-y-4 animate-in fade-in">
                  {!dnc && (
                    <div className="grid gap-1.5">
                      <Label htmlFor="next-action" className="text-xs">Next action (what to do on the next call)</Label>
                      <Input id="next-action" value={nextAction} onChange={(e) => setNextAction(e.target.value)} placeholder="e.g. Confirm MSET registration" />
                    </div>
                  )}
                  <label className="flex items-start justify-between gap-4 rounded-xl border border-rose-500/30 bg-rose-500/5 p-3">
                    <span className="grid gap-0.5">
                      <span className="text-sm font-medium">Parent asked not to be contacted</span>
                      <span className="text-xs text-muted-foreground">Stops all calls and asks the counselor to review.</span>
                    </span>
                    <Switch checked={dnc} onCheckedChange={setDnc} />
                  </label>
                </div>
              )}
            </section>
          )}
        </div>

        <div className="border-t bg-background px-5 py-4">
          <Button className="h-11 w-full" disabled={!ready || pending} onClick={submit}>
            {pending ? <Spinner /> : <Check />}
            Save follow-up
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

function PurposePicker({ value, onChange, stage, purposes }: { value: string; onChange: (v: string) => void; stage: Stage | null; purposes: PickItem[] }) {
  const [open, setOpen] = useState(false)
  const label = (c: string) => purposes.find((p) => p.code === c)?.label ?? c
  const next = (stage ? NEXT_PURPOSES[stage] : []).filter((c) => purposes.some((p) => p.code === c))
  const rest = purposes.filter((p) => !next.includes(p.code))
  const otherPicked = !!value && !next.includes(value)
  return (
    <div className="grid gap-2 pt-1">
      <span className="text-xs text-muted-foreground">Purpose of the next follow-up{stage && next.length > 0 ? ", based on where this enquiry is now" : ""}</span>
      <div className="flex flex-wrap gap-1.5">
        {next.map((c, i) => (
          <button
            key={c}
            type="button"
            onClick={() => onChange(c)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all duration-200",
              value === c ? "border-foreground bg-foreground text-background" : "hover:border-foreground/30 hover:bg-muted/60",
            )}
          >
            {value === c && <Check className="size-3" />}
            {label(c)}
            {i === 0 && value !== c && <span className="rounded-full bg-amber-500/15 px-1.5 text-[10px] text-amber-700 dark:text-amber-300">Suggested</span>}
          </button>
        ))}
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              className={cn(
                "inline-flex items-center gap-1 rounded-full border border-dashed px-3 py-1.5 text-xs font-medium transition-all duration-200",
                otherPicked ? "border-solid border-foreground bg-foreground text-background" : "text-muted-foreground hover:border-foreground/30 hover:text-foreground",
              )}
            >
              {otherPicked ? label(value) : "Other…"}
              <ChevronDown className="size-3" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-64 p-1">
            <div className="max-h-64 overflow-y-auto">
              {rest.map((p) => (
                <button
                  key={p.code}
                  type="button"
                  onClick={() => {
                    onChange(p.code)
                    setOpen(false)
                  }}
                  className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-muted"
                >
                  {p.label}
                  {value === p.code && <Check className="size-3.5" />}
                </button>
              ))}
            </div>
          </PopoverContent>
        </Popover>
      </div>
    </div>
  )
}
