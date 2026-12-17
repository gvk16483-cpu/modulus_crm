"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { CheckCircle2, CircleDot, Plus } from "lucide-react"
import { toast } from "sonner"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Spinner } from "@/components/ui/spinner"
import { addConcern, addressConcern } from "@/lib/actions/admissions"
import { fmtDate } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { PickItem } from "@/lib/types"

type Concern = {
  id: string
  category: string
  description: string
  status: "pending" | "addressed"
  raised_at: string
  addressed_at: string | null
  addressed_note: string | null
  raiser: { full_name: string } | null
  addresser: { full_name: string } | null
}

export function ConcernsPanel({ enquiryId, concerns, categories, canAddress, canAdd }: { enquiryId: string; concerns: Concern[]; categories: PickItem[]; canAddress: boolean; canAdd: boolean }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [adding, setAdding] = useState(false)
  const [cat, setCat] = useState(categories[0]?.code ?? "other")
  const [desc, setDesc] = useState("")
  const [addressing, setAddressing] = useState<string | null>(null)
  const [note, setNote] = useState("")
  const label = (c: string) => categories.find((x) => x.code === c)?.label ?? c.replace(/_/g, " ")

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, msg: string, after: () => void) =>
    start(async () => {
      const r = await fn()
      if (!r.ok) return void toast.error((r as { error: string }).error)
      toast.success(msg)
      after()
      router.refresh()
    })

  const sorted = [...concerns].sort((a, b) => (a.status === b.status ? 0 : a.status === "pending" ? -1 : 1))

  return (
    <div className="space-y-3">
      {canAdd && (
        <Card className="gap-0 p-0">
          {!adding ? (
            <button onClick={() => setAdding(true)} className="flex items-center gap-2 px-5 py-3.5 text-sm text-muted-foreground hover:text-foreground">
              <Plus className="size-4" /> Add a parent concern
            </button>
          ) : (
            <div className="space-y-3 p-4">
              <NativeSelect value={cat} onChange={(e) => setCat(e.target.value)} className="w-full">
                {categories.map((c) => (
                  <NativeSelectOption key={c.code} value={c.code}>{c.label}</NativeSelectOption>
                ))}
              </NativeSelect>
              <Textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={3} placeholder="What is the parent worried about?" className="resize-none" />
              <div className="flex justify-end gap-2">
                <Button variant="ghost" size="sm" onClick={() => setAdding(false)}>Cancel</Button>
                <Button size="sm" disabled={pending || desc.trim().length < 3} onClick={() => run(() => addConcern(enquiryId, cat, desc), "Concern added", () => { setDesc(""); setAdding(false) })}>
                  {pending && <Spinner />} Add concern
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {sorted.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">No concerns recorded.</p>}

      {sorted.map((c) => (
        <Card key={c.id} className={cn("gap-0 p-0", c.status === "addressed" && "bg-muted/30")}>
          <div className="flex gap-3 px-5 py-4">
            {c.status === "pending" ? <CircleDot className="mt-0.5 size-4 shrink-0 text-rose-500" /> : <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />}
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium">{label(c.category)}</span>
                <span className="text-xs text-muted-foreground">
                  Raised {fmtDate(c.raised_at)} by {c.raiser?.full_name ?? "—"}
                </span>
              </div>
              <p className="text-sm">{c.description}</p>
              {c.status === "addressed" && (
                <p className="text-xs text-muted-foreground">
                  Addressed {fmtDate(c.addressed_at)} by {c.addresser?.full_name ?? "—"}
                  {c.addressed_note ? `: ${c.addressed_note}` : ""}
                </p>
              )}
              {addressing === c.id && (
                <div className="space-y-2 pt-2">
                  <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="How was it addressed?" className="resize-none" autoFocus />
                  <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setAddressing(null)}>Cancel</Button>
                    <Button size="sm" disabled={pending || note.trim().length < 3} onClick={() => run(() => addressConcern(c.id, note), "Marked as addressed", () => { setNote(""); setAddressing(null) })}>
                      {pending && <Spinner />} Mark addressed
                    </Button>
                  </div>
                </div>
              )}
            </div>
            {c.status === "pending" && canAddress && addressing !== c.id && (
              <Button variant="outline" size="sm" onClick={() => { setAddressing(c.id); setNote("") }}>Address</Button>
            )}
          </div>
        </Card>
      ))}
    </div>
  )
}
