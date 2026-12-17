"use client"

import { useEffect, useState } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Search, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { cn } from "@/lib/utils"
import { STAGES } from "@/lib/format"

type Opt = { value: string; label: string }

const QUICK = [
  { key: "mine", value: "1", label: "Mine" },
  { key: "unassigned", value: "1", label: "Needs counselor" },
  { key: "overdue", value: "1", label: "Overdue" },
  { key: "flagged", value: "1", label: "Flagged" },
  { key: "created", value: "today", label: "New today" },
]

export function EnquiryFiltersBar({ courses, sources, counselors }: { courses: Opt[]; sources: Opt[]; counselors: Opt[] }) {
  const router = useRouter()
  const pathname = usePathname()
  const sp = useSearchParams()
  const [q, setQ] = useState(sp.get("q") ?? "")

  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(sp.toString())
    if (value) next.set(key, value)
    else next.delete(key)
    next.delete("page")
    router.replace(`${pathname}?${next.toString()}`)
  }

  useEffect(() => {
    const t = setTimeout(() => {
      if ((sp.get("q") ?? "") !== q) set("q", q || null)
    }, 300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  const active = [...sp.keys()].filter((k) => k !== "page" && k !== "view").length

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 lg:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Student, parent, enquiry no., phone or school" className="h-10 pl-9" />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 lg:flex">
          <NativeSelect value={sp.get("interest") ?? ""} onChange={(e) => set("interest", e.target.value || null)} className="h-10" aria-label="Interest">
            <NativeSelectOption value="">Any interest</NativeSelectOption>
            <NativeSelectOption value="interested">Interested</NativeSelectOption>
            <NativeSelectOption value="undecided">Undecided</NativeSelectOption>
            <NativeSelectOption value="not_interested">Not interested</NativeSelectOption>
            <NativeSelectOption value="none">Not yet known</NativeSelectOption>
          </NativeSelect>
          <NativeSelect value={sp.get("stage") ?? ""} onChange={(e) => set("stage", e.target.value || null)} className="h-10" aria-label="Stage">
            <NativeSelectOption value="">Any stage</NativeSelectOption>
            {STAGES.filter((s) => !["admitted", "not_admitted"].includes(s.code)).map((s) => (
              <NativeSelectOption key={s.code} value={s.code}>{s.label}</NativeSelectOption>
            ))}
          </NativeSelect>
          <NativeSelect value={sp.get("course") ?? ""} onChange={(e) => set("course", e.target.value || null)} className="h-10" aria-label="Course">
            <NativeSelectOption value="">Any course</NativeSelectOption>
            {courses.map((c) => <NativeSelectOption key={c.value} value={c.value}>{c.label}</NativeSelectOption>)}
          </NativeSelect>
          <NativeSelect value={sp.get("counselor") ?? ""} onChange={(e) => set("counselor", e.target.value || null)} className="h-10" aria-label="Counselor">
            <NativeSelectOption value="">Any counselor</NativeSelectOption>
            {counselors.map((c) => <NativeSelectOption key={c.value} value={c.value}>{c.label}</NativeSelectOption>)}
          </NativeSelect>
          <NativeSelect value={sp.get("source") ?? ""} onChange={(e) => set("source", e.target.value || null)} className="h-10" aria-label="Source">
            <NativeSelectOption value="">Any source</NativeSelectOption>
            {sources.map((c) => <NativeSelectOption key={c.value} value={c.value}>{c.label}</NativeSelectOption>)}
          </NativeSelect>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {QUICK.map((f) => {
          const on = sp.get(f.key) === f.value
          return (
            <button key={f.key} onClick={() => set(f.key, on ? null : f.value)} className={cn("rounded-full border px-3 py-1 text-xs transition-colors", on ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>
              {f.label}
            </button>
          )
        })}
        <span className="mx-1 h-4 w-px bg-border" />
        {[
          { v: "", label: "Open" },
          { v: "closed", label: "Closed" },
          { v: "all", label: "All" },
        ].map((s) => (
          <button key={s.label} onClick={() => set("status", s.v || null)} className={cn("rounded-full px-2.5 py-1 text-xs", (sp.get("status") ?? "") === s.v ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:text-foreground")}>
            {s.label}
          </button>
        ))}
        {active > 0 && (
          <button onClick={() => { setQ(""); router.replace(pathname + (sp.get("view") ? `?view=${sp.get("view")}` : "")) }} className="ml-auto flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <X className="size-3.5" /> Clear
          </button>
        )}
      </div>
    </div>
  )
}
