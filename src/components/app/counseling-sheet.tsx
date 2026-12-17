"use client"

import { useEffect, useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Check, Lock, Plus, X } from "lucide-react"
import { toast } from "sonner"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Spinner } from "@/components/ui/spinner"
import { logCounseling } from "@/lib/actions/admissions"
import { INTEREST, addDaysISO, fmtDate, isSunday, todayIST, workingDay } from "@/lib/format"
import { useIsMobile } from "@/hooks/use-mobile"
import { cn } from "@/lib/utils"
import type { EnquiryRow, Interest, PickItem } from "@/lib/types"

const MODES = [
  { v: "in_person", label: "In person" },
  { v: "phone", label: "Phone" },
  { v: "video", label: "Video" },
]

const PICKED: Record<Interest, string> = {
  interested: "border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  undecided: "border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  not_interested: "border-rose-500 bg-rose-500/10 text-rose-700 dark:text-rose-400",
}

export function CounselingSheet({
  open,
  onOpenChange,
  enquiry: e,
  purposes,
  concernCategories,
  pendingConcerns,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  enquiry: EnquiryRow
  purposes: PickItem[]
  concernCategories: PickItem[]
  pendingConcerns: { id: string; category: string; description: string }[]
}) {
  const isMobile = useIsMobile()
  const router = useRouter()
  const [pending, start] = useTransition()
  const [mode, setMode] = useState("in_person")
  const [attendees, setAttendees] = useState("")
  const [discussion, setDiscussion] = useState("")
  const [explained, setExplained] = useState("")
  const [interest, setInterest] = useState<Interest | null>(null)
  const [addressed, setAddressed] = useState<string[]>([])
  const [newConcerns, setNewConcerns] = useState<{ category: string; description: string }[]>([])
  const [postMset, setPostMset] = useState(false)
  const [nextDate, setNextDate] = useState("")
  const [nextTime, setNextTime] = useState("")
  const [nextPurpose, setNextPurpose] = useState("counseling_feedback")
  const [nextAction, setNextAction] = useState("")
  const dates = useMemo(() => [1, 2, 3, 7].map((n) => workingDay(addDaysISO(todayIST(), n))).filter((d, i, a) => a.indexOf(d) === i), [])
  const catLabel = (c: string) => concernCategories.find((x) => x.code === c)?.label ?? c

  useEffect(() => {
    if (!open) return
    setMode("in_person")
    setAttendees("")
    setDiscussion("")
    setExplained("")
    setInterest(null)
    setAddressed([])
    setNewConcerns([])
    setPostMset(e.stage === "mset" || e.stage === "decision")
    setNextDate(dates[1] ?? dates[0])
    setNextTime("")
    setNextPurpose(purposes.some((p) => p.code === "counseling_feedback") ? "counseling_feedback" : "")
    setNextAction("")
  }, [open, e.stage, dates, purposes])

  const ready = discussion.trim().length >= 3 && !!interest && !!nextDate

  function submit() {
    start(async () => {
      const r = await logCounseling({
        enquiry_id: e.id,
        mode,
        attendees,
        discussion,
        explained,
        interest_level: interest,
        is_post_mset: postMset,
        new_concerns: newConcerns.filter((c) => c.description.trim()),
        addressed_concern_ids: addressed,
        next_followup_date: nextDate,
        next_followup_time: nextTime || null,
        next_purpose: nextPurpose || null,
        next_action: nextAction || null,
      })
      if (!r.ok) return void toast.error(r.error)
      toast.success("Counseling session saved")
      onOpenChange(false)
      router.refresh()
    })
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side={isMobile ? "bottom" : "right"} className={cn("flex flex-col gap-0 p-0", isMobile ? "max-h-[94svh] rounded-t-2xl" : "w-full sm:max-w-[520px]")}>
        <SheetHeader className="border-b px-5 pt-5 pb-4">
          <SheetTitle className="text-lg">Record counseling</SheetTitle>
          <SheetDescription>
            <span className="font-medium text-foreground">{e.student_name}</span> <span className="font-mono text-xs">{e.enquiry_no}</span>
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-muted p-1">
            {MODES.map((m) => (
              <button key={m.v} type="button" onClick={() => setMode(m.v)} className={cn("rounded-lg py-2 text-xs font-medium text-muted-foreground transition-all", mode === m.v && "bg-background text-foreground shadow-sm")}>
                {m.label}
              </button>
            ))}
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="att" className="text-xs">Who attended</Label>
            <Input id="att" value={attendees} onChange={(x) => setAttendees(x.target.value)} placeholder="e.g. Student, father and mother" />
          </div>

          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="disc" className="text-xs tracking-wide text-muted-foreground uppercase">
                What was discussed <span className="text-rose-500">*</span>
              </Label>
              <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <Lock className="size-3" /> Permanent once saved
              </span>
            </div>
            <Textarea id="disc" value={discussion} onChange={(x) => setDiscussion(x.target.value)} rows={4} className="resize-none text-[15px]" placeholder="The family's questions, the student's goals, how they responded…" />
            <Textarea value={explained} onChange={(x) => setExplained(x.target.value)} rows={2} className="resize-none" placeholder="What you explained (programme, fee, hostel, MSET…). Optional." />
          </section>

          <section className="space-y-2.5">
            <Label className="text-xs tracking-wide text-muted-foreground uppercase">
              Family&apos;s interest after the session <span className="text-rose-500">*</span>
            </Label>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(INTEREST) as Interest[]).map((k) => (
                <button key={k} type="button" onClick={() => setInterest(k)} className={cn("flex flex-col items-center gap-1.5 rounded-xl border-2 px-2 py-3 text-xs font-medium transition-all active:scale-[0.98]", interest === k ? PICKED[k] : "border-border hover:border-foreground/20")}>
                  <span className={cn("size-2.5 rounded-full", INTEREST[k].dot)} />
                  {INTEREST[k].label}
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-2.5">
            <Label className="text-xs tracking-wide text-muted-foreground uppercase">Parent concerns</Label>
            {pendingConcerns.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs text-muted-foreground">Tick the ones you addressed today.</p>
                {pendingConcerns.map((c) => {
                  const on = addressed.includes(c.id)
                  return (
                    <button key={c.id} type="button" onClick={() => setAddressed((a) => (on ? a.filter((x) => x !== c.id) : [...a, c.id]))} className={cn("flex w-full items-start gap-2.5 rounded-lg border p-2.5 text-left text-sm transition-all", on && "border-emerald-500/60 bg-emerald-500/8")}>
                      <span className={cn("mt-0.5 grid size-4 shrink-0 place-items-center rounded border", on && "border-emerald-600 bg-emerald-600 text-white")}>{on && <Check className="size-3" />}</span>
                      <span>
                        <span className="mr-1.5 text-xs font-medium text-muted-foreground">{catLabel(c.category)}</span>
                        {c.description}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
            {newConcerns.map((c, i) => (
              <div key={i} className="grid grid-cols-[130px_1fr_auto] gap-2">
                <NativeSelect value={c.category} onChange={(x) => setNewConcerns((l) => l.map((y, j) => (j === i ? { ...y, category: x.target.value } : y)))}>
                  {concernCategories.map((k) => (
                    <NativeSelectOption key={k.code} value={k.code}>{k.label}</NativeSelectOption>
                  ))}
                </NativeSelect>
                <Input value={c.description} onChange={(x) => setNewConcerns((l) => l.map((y, j) => (j === i ? { ...y, description: x.target.value } : y)))} placeholder="New concern raised" />
                <Button variant="ghost" size="icon" onClick={() => setNewConcerns((l) => l.filter((_, j) => j !== i))} aria-label="Remove">
                  <X />
                </Button>
              </div>
            ))}
            <Button variant="outline" size="sm" onClick={() => setNewConcerns((l) => [...l, { category: concernCategories[0]?.code ?? "other", description: "" }])}>
              <Plus /> New concern
            </Button>
          </section>

          <label className="flex items-center justify-between gap-4 rounded-xl border p-3">
            <span className="grid gap-0.5">
              <span className="text-sm font-medium">Post-MSET counseling</span>
              <span className="text-xs text-muted-foreground">Discussed the MSET result and scholarship.</span>
            </span>
            <Switch checked={postMset} onCheckedChange={setPostMset} />
          </label>

          <section className="space-y-2.5">
            <Label className="text-xs tracking-wide text-muted-foreground uppercase">
              Next follow-up <span className="text-rose-500">*</span>
            </Label>
            <div className="flex flex-wrap gap-2">
              {dates.map((d) => (
                <button key={d} type="button" onClick={() => setNextDate(d)} className={cn("rounded-lg border px-3 py-2 text-xs transition-all", nextDate === d ? "border-foreground bg-foreground text-background" : "hover:border-foreground/30")}>
                  {fmtDate(d, { weekday: "short", day: "numeric", month: "short" })}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <Input
                type="date"
                min={todayIST()}
                value={nextDate}
                onChange={(x) => {
                  const v = x.target.value
                  if (v && isSunday(v)) {
                    toast.message("Sundays are skipped. Moved to Monday.")
                    setNextDate(workingDay(v))
                  } else setNextDate(v)
                }}
                aria-label="Next follow-up date"
              />
              <Input type="time" value={nextTime} onChange={(x) => setNextTime(x.target.value)} className="w-32" aria-label="Time" />
            </div>
            <NativeSelect value={nextPurpose} onChange={(x) => setNextPurpose(x.target.value)} className="w-full">
              <NativeSelectOption value="">Purpose…</NativeSelectOption>
              {purposes.map((p) => (
                <NativeSelectOption key={p.code} value={p.code}>{p.label}</NativeSelectOption>
              ))}
            </NativeSelect>
            <Input value={nextAction} onChange={(x) => setNextAction(x.target.value)} placeholder="Next action, e.g. Share hostel photos on WhatsApp" />
            <p className="text-xs text-muted-foreground">Goes to {e.telecaller_name ? `${e.telecaller_name} (telecaller)` : "you"}.</p>
          </section>
        </div>

        <div className="border-t bg-background px-5 py-4">
          <Button className="h-11 w-full" disabled={!ready || pending} onClick={submit}>
            {pending ? <Spinner /> : <Check />} Save session
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}
