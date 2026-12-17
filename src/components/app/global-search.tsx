"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Search } from "lucide-react"
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Kbd } from "@/components/ui/kbd"
import { createClient } from "@/lib/supabase/client"
import { InterestDot } from "./interest"
import { prettyPhone, stageLabel } from "@/lib/format"
import type { Interest, Stage } from "@/lib/types"

type Hit = { id: string; enquiry_no: string; student_name: string; parent_name: string | null; mobile1: string; stage: Stage; interest_level: Interest | null; course_code: string | null }

export function GlobalSearch() {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState("")
  const [hits, setHits] = useState<Hit[]>([])
  const [loading, setLoading] = useState(false)
  const router = useRouter()
  const supabase = useRef(createClient())

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement))) {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  useEffect(() => {
    const term = q.trim()
    if (term.length < 2) {
      setHits([])
      return
    }
    setLoading(true)
    const t = setTimeout(async () => {
      const safe = term.replace(/[%,()]/g, " ")
      const digits = term.replace(/\D/g, "")
      const ors = [`student_name.ilike.%${safe}%`, `parent_name.ilike.%${safe}%`, `enquiry_no.ilike.%${safe}%`]
      if (digits.length >= 4) ors.push(`mobile1_norm.like.%${digits}%`, `mobile2_norm.like.%${digits}%`)
      const { data } = await supabase.current
        .from("enquiry_list")
        .select("id, enquiry_no, student_name, parent_name, mobile1, stage, interest_level, course_code")
        .or(ors.join(","))
        .order("created_at", { ascending: false })
        .limit(12)
      setHits((data as Hit[]) ?? [])
      setLoading(false)
    }, 180)
    return () => clearTimeout(t)
  }, [q])

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex h-8 items-center gap-2 rounded-md border bg-muted/40 px-2.5 text-sm text-muted-foreground shadow-xs transition-colors hover:bg-muted sm:w-56 lg:w-72"
      >
        <Search className="size-4" />
        <span className="hidden truncate sm:inline">Search students, phones…</span>
        <Kbd className="ml-auto hidden sm:inline-flex">Ctrl K</Kbd>
      </button>
      <CommandDialog open={open} onOpenChange={setOpen} shouldFilter={false} title="Search enquiries" description="Find a family by name, enquiry number or phone">
        <CommandInput placeholder="Type a name, MKP-27-… or a phone number" value={q} onValueChange={setQ} />
        <CommandList>
          <CommandEmpty>{q.trim().length < 2 ? "Start typing to search." : loading ? "Searching…" : "No matching enquiries."}</CommandEmpty>
          {hits.length > 0 && (
            <CommandGroup heading="Enquiries">
              {hits.map((h) => (
                <CommandItem
                  key={h.id}
                  value={h.id}
                  onSelect={() => {
                    setOpen(false)
                    setQ("")
                    router.push(`/enquiries/${h.id}`)
                  }}
                  className="gap-3 py-2.5"
                >
                  <InterestDot level={h.interest_level} />
                  <div className="grid min-w-0 flex-1">
                    <span className="truncate font-medium">{h.student_name}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {h.parent_name ?? "Parent"} · {prettyPhone(h.mobile1)}
                    </span>
                  </div>
                  <div className="grid text-right text-xs">
                    <span className="font-mono text-muted-foreground">{h.enquiry_no}</span>
                    <span className="text-muted-foreground">{[h.course_code, stageLabel(h.stage)].filter(Boolean).join(" · ")}</span>
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
        </CommandList>
      </CommandDialog>
    </>
  )
}
