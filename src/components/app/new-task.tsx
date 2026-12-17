"use client"

import { DatePicker } from "@/components/ui/date-picker"
import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Plus } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Spinner } from "@/components/ui/spinner"
import { createTask } from "@/lib/actions/admissions"
import { todayIST } from "@/lib/format"

export function NewTaskButton({ staff, canAssign, meId }: { staff: { id: string; full_name: string }[]; canAssign: boolean; meId: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [pending, start] = useTransition()
  const [title, setTitle] = useState("")
  const [desc, setDesc] = useState("")
  const [due, setDue] = useState(todayIST())
  const [time, setTime] = useState("")
  const [to, setTo] = useState(meId)
  const [priority, setPriority] = useState("normal")

  function save() {
    start(async () => {
      const r = await createTask({ title, description: desc, due_date: due, due_time: time || null, assigned_to: to, priority, task_type: "general" })
      if (!r.ok) return void toast.error(r.error)
      toast.success("Task created")
      setOpen(false)
      setTitle("")
      setDesc("")
      router.refresh()
    })
  }

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus /> New task
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New task</DialogTitle>
            <DialogDescription>For anything that isn&apos;t a follow-up call. Follow-ups are created from a student&apos;s profile.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="t-title">Title</Label>
              <Input id="t-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Prepare MSET hall tickets" autoFocus />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="t-desc">Details</Label>
              <Textarea id="t-desc" value={desc} onChange={(e) => setDesc(e.target.value)} rows={2} className="resize-none" />
            </div>
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <DatePicker value={due} onChange={setDue} min={todayIST()} noSundays aria-label="Due date" />
              <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="w-32" aria-label="Time" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              {canAssign && (
                <NativeSelect value={to} onChange={(e) => setTo(e.target.value)} aria-label="Assign to">
                  {staff.map((s) => (
                    <NativeSelectOption key={s.id} value={s.id}>{s.id === meId ? "Me" : s.full_name}</NativeSelectOption>
                  ))}
                </NativeSelect>
              )}
              <NativeSelect value={priority} onChange={(e) => setPriority(e.target.value)} aria-label="Priority">
                <NativeSelectOption value="normal">Normal priority</NativeSelectOption>
                <NativeSelectOption value="high">High priority</NativeSelectOption>
                <NativeSelectOption value="urgent">Urgent</NativeSelectOption>
              </NativeSelect>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={pending || title.trim().length < 3 || !due} onClick={save}>
              {pending && <Spinner />} Create task
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
