"use client"

import { DatePicker } from "@/components/ui/date-picker"
import { useEffect, useMemo, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AlertCircle, ArrowRight, Check, Phone, Sparkles, UserRound, Users } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Spinner } from "@/components/ui/spinner"
import { createEnquiry, findDuplicates, updateEnquiry } from "@/lib/actions/admissions"
import { stageLabel, todayIST } from "@/lib/format"
import { cn } from "@/lib/utils"
import { Magnetic } from "@/components/effects/magnetic"
import { PageHeader } from "./page-header"
import type { Course, EnquiryRow, PickItem, Stage } from "@/lib/types"

type StaffOpt = { id: string; full_name: string; pending: number; overdue: number; roles: string[] }
type Dup = Awaited<ReturnType<typeof findDuplicates>>[number]

const CLASSES = Array.from({ length: 7 }, (_, i) => i + 6)

function Field({ label, required, children, className, hint }: { label: string; required?: boolean; children: React.ReactNode; className?: string; hint?: string }) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label className="text-xs font-medium text-muted-foreground">
        {label} {required && <span className="text-rose-500">*</span>}
      </Label>
      {children}
      {hint && <span className="text-[11px] text-muted-foreground">{hint}</span>}
    </div>
  )
}

function Chips({ options, value, onChange }: { options: { v: string; label: string }[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          onClick={() => onChange(value === o.v ? "" : o.v)}
          className={cn("h-9 rounded-lg border px-3 text-sm transition-all", value === o.v ? "border-foreground bg-foreground text-background" : "hover:border-foreground/30")}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function EnquiryForm({
  mode,
  campusId,
  campuses,
  lists,
  courses,
  counselors = [],
  telecallers = [],
  initial,
}: {
  mode: "create" | "edit"
  campusId: string | null
  campuses: { id: string; code: string; name: string }[]
  lists: Record<string, PickItem[]>
  courses: Course[]
  counselors?: StaffOpt[]
  telecallers?: StaffOpt[]
  initial?: Partial<EnquiryRow>
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [quick, setQuick] = useState(mode === "create")
  const [v, setV] = useState<Record<string, string>>(() => {
    const o: Record<string, string> = { channel: "walk_in", campus_id: campusId ?? "" }
    if (initial) for (const [k, val] of Object.entries(initial)) if (val !== null && val !== undefined && typeof val !== "object") o[k] = String(val)
    return o
  })
  const [dups, setDups] = useState<Dup[]>([])
  const set = (k: string) => (val: string) => setV((s) => ({ ...s, [k]: val }))
  const inp = (k: string) => ({ value: v[k] ?? "", onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => set(k)(e.target.value) })

  const course = courses.find((c) => c.id === v.course_id)
  const autoCounselor = counselors.length === 1 ? counselors[0] : null

  useEffect(() => {
    const m1 = (v.mobile1 ?? "").replace(/\D/g, "")
    const m2 = (v.mobile2 ?? "").replace(/\D/g, "")
    if (m1.length < 10 && m2.length < 10) return setDups([])
    const t = setTimeout(async () => setDups(await findDuplicates(v.mobile1, v.mobile2, initial?.id)), 350)
    return () => clearTimeout(t)
  }, [v.mobile1, v.mobile2, initial?.id])

  // Picking a course suggests the admission class (JEE/NEET start in Class 11)
  useEffect(() => {
    if (!course || v.admission_class) return
    if (course.min_class === 11) setV((s) => ({ ...s, admission_class: "11", present_class: s.present_class || "10" }))
  }, [course, v.admission_class])

  const valid = (v.student_name ?? "").trim().length > 1 && (v.mobile1 ?? "").replace(/\D/g, "").length === 10
  const filled = useMemo(
    () => ["dob", "parent_name", "present_class", "admission_class", "board", "course_id", "admission_type", "school_name", "source"].filter((k) => v[k]).length,
    [v],
  )

  function submit() {
    start(async () => {
      const payload: Record<string, unknown> = { ...v }
      for (const k of Object.keys(payload)) if (payload[k] === "") payload[k] = null
      const res = mode === "create" ? await createEnquiry(payload) : await updateEnquiry(initial!.id!, payload)
      if (!res.ok) return void toast.error(res.error)
      if (mode === "create") {
        const e = res.data as { id: string; enquiry_no: string }
        toast.success(`Enquiry ${e.enquiry_no} created`)
        router.push(`/enquiries/${e.id}`)
      } else {
        toast.success("Changes saved. The old values are kept in the history.")
        router.push(`/enquiries/${initial!.id}`)
        router.refresh()
      }
    })
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={mode === "create" ? "New enquiry" : `Edit ${initial?.student_name}`}
        description={mode === "create" ? "Only the student's name and one phone number are required. Complete the rest now or later." : "Every change is recorded with who made it and the old value."}
        actions={
          mode === "create" && (
            <div className="flex rounded-lg bg-muted p-1 text-sm">
              <button type="button" onClick={() => setQuick(true)} className={cn("flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-all", quick ? "bg-background shadow-sm" : "text-muted-foreground")}>
                <Phone className="size-3.5" /> Quick
              </button>
              <button type="button" onClick={() => setQuick(false)} className={cn("flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-all", !quick ? "bg-background shadow-sm" : "text-muted-foreground")}>
                <Sparkles className="size-3.5" /> Full form
              </button>
            </div>
          )
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Student & parent</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Student name" required>
            <Input {...inp("student_name")} autoFocus={mode === "create"} placeholder="Full name" className="h-10" />
          </Field>
          <Field label="Parent / guardian name">
            <Input {...inp("parent_name")} placeholder="Full name" className="h-10" />
          </Field>
          <Field label="Mobile number 1" required>
            <Input {...inp("mobile1")} inputMode="tel" placeholder="98480 12345" className="h-10 tabular" />
          </Field>
          <Field label="Mobile number 2">
            <Input {...inp("mobile2")} inputMode="tel" placeholder="Optional" className="h-10 tabular" />
          </Field>
          {dups.length > 0 && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/8 p-3 sm:col-span-2">
              <div className="mb-2 flex items-center gap-2 text-sm font-medium text-amber-800 dark:text-amber-300">
                <AlertCircle className="size-4" /> This number is already on {dups.length} {dups.length === 1 ? "enquiry" : "enquiries"}
              </div>
              <p className="mb-2 text-xs text-muted-foreground">If it&apos;s the same student, open the existing enquiry instead. Siblings can share a parent&apos;s number, so carry on if it&apos;s a different child.</p>
              <ul className="grid gap-1.5">
                {dups.map((d) => (
                  <li key={d.id}>
                    <Link href={`/enquiries/${d.id}`} target="_blank" className="flex items-center gap-2 rounded-lg bg-background px-3 py-2 text-sm hover:bg-muted">
                      <Users className="size-4 text-muted-foreground" />
                      <span className="font-medium">{d.student_name}</span>
                      <span className="text-muted-foreground">{d.parent_name}</span>
                      <span className="ml-auto font-mono text-xs text-muted-foreground">{d.enquiry_no}</span>
                      <span className="text-xs text-muted-foreground">{stageLabel(d.stage as Stage)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Field label="How did they reach us?" className="sm:col-span-2">
            <Chips options={(lists.channel ?? []).map((c) => ({ v: c.code, label: c.label }))} value={v.channel ?? ""} onChange={set("channel")} />
          </Field>
          <Field label="Programme">
            <NativeSelect {...inp("course_id")} className="h-10 w-full">
              <NativeSelectOption value="">Choose…</NativeSelectOption>
              {courses.map((c) => (
                <NativeSelectOption key={c.id} value={c.id}>
                  {c.name}{c.duration_years > 1 ? ` (${c.duration_years}-year)` : ""}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Seeking admission into">
            <NativeSelect {...inp("admission_class")} className="h-10 w-full">
              <NativeSelectOption value="">Class…</NativeSelectOption>
              {CLASSES.filter((c) => !course || (c >= course.min_class && c <= course.max_class)).map((c) => (
                <NativeSelectOption key={c} value={String(c)}>Class {c}</NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
        </CardContent>
      </Card>

      {!quick && (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Academic background</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-3">
              <Field label="Date of birth">
                <Input type="date" {...inp("dob")} max={todayIST()} className="h-10" />
              </Field>
              <Field label="Gender">
                <Chips options={[{ v: "male", label: "Male" }, { v: "female", label: "Female" }]} value={v.gender ?? ""} onChange={set("gender")} />
              </Field>
              <Field label="Present class">
                <NativeSelect {...inp("present_class")} className="h-10 w-full">
                  <NativeSelectOption value="">Class…</NativeSelectOption>
                  {Array.from({ length: 8 }, (_, i) => i + 5).map((c) => <NativeSelectOption key={c} value={String(c)}>Class {c}</NativeSelectOption>)}
                </NativeSelect>
              </Field>
              <Field label="Current school" className="sm:col-span-2">
                <Input {...inp("school_name")} className="h-10" />
              </Field>
              <Field label="Board">
                <NativeSelect {...inp("board")} className="h-10 w-full">
                  <NativeSelectOption value="">Choose…</NativeSelectOption>
                  {(lists.board ?? []).map((b) => <NativeSelectOption key={b.code} value={b.code}>{b.label}</NativeSelectOption>)}
                </NativeSelect>
              </Field>
              <Field label="Academic performance" className="sm:col-span-3">
                <Input {...inp("academic_performance")} placeholder="e.g. 92% in Class 9, strong in maths" className="h-10" />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Family & preferences</CardTitle>
              <CardDescription>These drive the conversation starters on the student&apos;s profile.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field label="Admission preference">
                <Chips options={[{ v: "day", label: "Day scholar" }, { v: "hostel", label: "Hostel" }]} value={v.admission_type ?? ""} onChange={set("admission_type")} />
              </Field>
              <Field label="Relation">
                <Chips options={(lists.relation ?? []).map((r) => ({ v: r.code, label: r.label }))} value={v.parent_relation ?? ""} onChange={set("parent_relation")} />
              </Field>
              <Field label="Email">
                <Input type="email" {...inp("email")} className="h-10" />
              </Field>
              <Field label="Area / locality">
                <Input {...inp("locality")} placeholder="e.g. KPHB Colony" className="h-10" />
              </Field>
              <Field label="Address" className="sm:col-span-2">
                <Textarea {...inp("address")} rows={2} />
              </Field>
              <Field label="Sibling details" className="sm:col-span-2">
                <Input {...inp("sibling_details")} placeholder="e.g. Elder sister studied at Modulus (2024)" className="h-10" />
              </Field>
              <Field label="Source">
                <NativeSelect {...inp("source")} className="h-10 w-full">
                  <NativeSelectOption value="">Choose…</NativeSelectOption>
                  {(lists.source ?? []).map((b) => <NativeSelectOption key={b.code} value={b.code}>{b.label}</NativeSelectOption>)}
                </NativeSelect>
              </Field>
              <Field label="Source details" hint="Who referred them, which ad…">
                <Input {...inp("source_detail")} className="h-10" />
              </Field>
              <Field label="Student's goal">
                <Input {...inp("student_goal")} placeholder="e.g. IIT Bombay CSE" className="h-10" />
              </Field>
              <Field label="Parent's main concern">
                <Input {...inp("primary_concern")} placeholder="e.g. Fees, distance, pressure" className="h-10" />
              </Field>
              <Field label="Other institutes considered">
                <Input {...inp("other_institutes")} className="h-10" />
              </Field>
              <Field label="Fee / scholarship expectation">
                <Input {...inp("fee_expectation")} className="h-10" />
              </Field>
              <Field label="Best time to call">
                <Input {...inp("preferred_contact_time")} placeholder="e.g. After 6 PM" className="h-10" />
              </Field>
              <Field label="Expected decision date">
                <DatePicker value={v.expected_decision_date ?? ""} onChange={set("expected_decision_date")} min={todayIST()} noSundays />
              </Field>
            </CardContent>
          </Card>
        </>
      )}

      {mode === "create" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Next steps</CardTitle>
            <CardDescription>
              {v.channel === "website"
                ? "Website enquiries go to a telecaller first, who qualifies the family and hands over to a counselor."
                : "Front Office assigns the Admission Counselor, who owns the enquiry."}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            {v.channel === "website" && telecallers.length > 1 ? (
              <Field label="Telecaller">
                <StaffPicker staff={telecallers} value={v.telecaller_id ?? ""} onChange={set("telecaller_id")} />
              </Field>
            ) : v.channel !== "website" && counselors.length > 1 ? (
              <Field label="Admission Counselor">
                <StaffPicker staff={counselors} value={v.counselor_id ?? ""} onChange={set("counselor_id")} />
              </Field>
            ) : (
              <p className="flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm">
                <UserRound className="size-4 text-muted-foreground" />
                {v.channel === "website"
                  ? telecallers.length === 1 ? `Goes to ${telecallers[0].full_name}, the campus telecaller.` : "No telecaller at this campus, so it goes to the counselor."
                  : autoCounselor ? `Goes to ${autoCounselor.full_name}, the campus counselor.` : "No counselor is set up at this campus yet. It will wait as unassigned."}
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Expected campus visit" hint="Shows on Front Office's visits list">
                <DatePicker value={v.expected_visit_date ?? ""} onChange={set("expected_visit_date")} min={todayIST()} noSundays />
              </Field>
              <Field label="Remarks from the enquiry">
                <Input {...inp("initial_remarks")} placeholder="Anything the parent mentioned" className="h-10" />
              </Field>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="sticky bottom-4 z-20">
        <div className="flex items-center justify-between gap-3 rounded-xl border bg-background/85 py-2.5 pr-2.5 pl-4 shadow-lg shadow-black/5 backdrop-blur-xl">
          <span className="text-xs text-muted-foreground">
            {quick ? "Quick enquiry. Complete the form later from the profile." : `${filled} of 9 key form fields filled`}
          </span>
          <Magnetic strength={0.15}>
            <Button disabled={!valid || pending} onClick={submit} className="h-9 min-w-36">
              {pending ? <Spinner /> : mode === "create" ? <ArrowRight /> : <Check />}
              {mode === "create" ? "Create enquiry" : "Save changes"}
            </Button>
          </Magnetic>
        </div>
      </div>
    </div>
  )
}

function StaffPicker({ staff, value, onChange }: { staff: StaffOpt[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {staff.map((s) => (
        <button
          key={s.id}
          type="button"
          onClick={() => onChange(value === s.id ? "" : s.id)}
          className={cn("flex items-center gap-3 rounded-xl border p-3 text-left transition-all", value === s.id ? "border-foreground ring-1 ring-foreground" : "hover:border-foreground/30")}
        >
          <div className="grid size-9 place-items-center rounded-full bg-muted text-xs font-semibold">
            {s.full_name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
          </div>
          <div className="grid flex-1">
            <span className="text-sm font-medium">{s.full_name}</span>
            <span className="text-xs text-muted-foreground">
              {s.pending} open · {s.overdue ? <span className="text-rose-600 dark:text-rose-400">{s.overdue} overdue</span> : "0 overdue"}
            </span>
          </div>
          {value === s.id && <Check className="size-4" />}
        </button>
      ))}
    </div>
  )
}
