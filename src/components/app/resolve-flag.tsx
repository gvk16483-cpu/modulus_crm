"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Spinner } from "@/components/ui/spinner"
import { resolveEscalation } from "@/lib/actions/admissions"
import { todayIST } from "@/lib/format"

export function ResolveFlagButton({ id, kind, name }: { id: string; kind: string; name: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState("")
  const [date, setDate] = useState("")
  const [pending, start] = useTransition()
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        Resolve
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Resolve flag</DialogTitle>
            <DialogDescription>{name}. Say what was done. This is saved in the history.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} className="resize-none" placeholder="e.g. Spoke to the counselor; parent is waiting for the MSET result." autoFocus />
            {kind === "no_decision" && (
              <div className="grid gap-1.5">
                <Label htmlFor="dd">New decision date (optional)</Label>
                <Input id="dd" type="date" min={todayIST()} value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              disabled={pending || note.trim().length < 3}
              onClick={() =>
                start(async () => {
                  const r = await resolveEscalation(id, note, date || undefined)
                  if (!r.ok) return void toast.error(r.error)
                  toast.success("Flag resolved")
                  setOpen(false)
                  router.refresh()
                })
              }
            >
              {pending && <Spinner />} Resolve
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
