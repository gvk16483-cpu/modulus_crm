"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AlarmClock, ArrowRight, PhoneCall } from "lucide-react"
import { toast } from "sonner"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { createClient } from "@/lib/supabase/client"
import { touchLastSeen } from "@/lib/actions/admissions"
import { fmtTime, todayIST } from "@/lib/format"
import { InterestDot } from "./interest"
import type { TaskRow } from "@/lib/types"

const SESSION_KEY = "modulus:reminder-shown"

/**
 * 1. When someone opens the CRM, shows today's and overdue work once per day.
 * 2. While the CRM stays open, pops a reminder when a task's scheduled time arrives.
 */
export function ReminderWatcher({ staffId }: { staffId: string }) {
  const [open, setOpen] = useState(false)
  const [tasks, setTasks] = useState<TaskRow[]>([])
  const fired = useRef(new Set<string>())
  const supabase = useRef(createClient())
  const router = useRouter()

  useEffect(() => {
    touchLastSeen()
    const today = todayIST()
    let cancelled = false

    async function fetchDue() {
      const { data } = await supabase.current
        .from("task_list")
        .select("*")
        .eq("assigned_to", staffId)
        .eq("status", "pending")
        .lte("due_date", today)
        .order("due_date")
        .order("due_time", { nullsFirst: false })
      return (data as TaskRow[]) ?? []
    }

    fetchDue().then((rows) => {
      if (cancelled) return
      setTasks(rows)
      const key = `${SESSION_KEY}:${staffId}:${today}`
      if (rows.length && !localStorage.getItem(key)) {
        localStorage.setItem(key, "1")
        setOpen(true)
      }
    })

    const tick = setInterval(async () => {
      const rows = await fetchDue()
      setTasks(rows)
      const now = new Date()
      const hhmm = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false }).format(now)
      for (const t of rows) {
        if (!t.due_time || t.due_date !== today || fired.current.has(t.id)) continue
        const due = t.due_time.slice(0, 5)
        if (due <= hhmm) {
          fired.current.add(t.id)
          // Only alert for times that arrived in the last 10 minutes; older ones already show as due
          const [h, m] = due.split(":").map(Number)
          const [nh, nm] = hhmm.split(":").map(Number)
          if (nh * 60 + nm - (h * 60 + m) <= 10) {
            toast(t.title, {
              description: `Scheduled for ${fmtTime(t.due_time)}${t.description ? ` · ${t.description}` : ""}`,
              icon: <AlarmClock className="size-4 text-brand" />,
              duration: 30_000,
              action: t.enquiry_id ? { label: "Open", onClick: () => router.push(`/enquiries/${t.enquiry_id}?log=1`) } : undefined,
            })
          }
        }
      }
    }, 30_000)

    return () => {
      cancelled = true
      clearInterval(tick)
    }
  }, [staffId, router])

  const overdue = tasks.filter((t) => t.bucket === "overdue")
  const today = tasks.filter((t) => t.bucket === "today")

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-lg">
        <div className="relative border-b bg-zinc-950 px-6 pt-6 pb-5 text-white">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(245,167,11,0.35),transparent_60%)]" />
          <DialogHeader className="relative text-left">
            <DialogTitle className="text-xl font-semibold tracking-tight">
              {tasks.length} {tasks.length === 1 ? "thing needs" : "things need"} you today
            </DialogTitle>
            <DialogDescription className="text-white/60">
              {today.length} scheduled for today{overdue.length ? ` · ${overdue.length} overdue and still waiting` : ""}
            </DialogDescription>
          </DialogHeader>
        </div>
        <ul className="max-h-[50vh] divide-y overflow-y-auto">
          {[...overdue, ...today].slice(0, 8).map((t) => (
            <li key={t.id}>
              <Link href={t.enquiry_id ? `/enquiries/${t.enquiry_id}` : "/tasks"} onClick={() => setOpen(false)} className="flex items-center gap-3 px-6 py-3 hover:bg-muted/60">
                <InterestDot level={t.interest_level} />
                <div className="grid min-w-0 flex-1">
                  <span className="truncate text-sm font-medium">{t.student_name ?? t.title}</span>
                  <span className="truncate text-xs text-muted-foreground">{t.title.split(" · ")[0]}</span>
                </div>
                <span className={t.bucket === "overdue" ? "text-xs font-medium text-rose-600 dark:text-rose-400" : "text-xs text-muted-foreground tabular"}>
                  {t.bucket === "overdue" ? "Overdue" : (fmtTime(t.due_time) ?? "Today")}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="flex items-center justify-between gap-2 border-t bg-muted/30 px-6 py-4">
          <span className="text-xs text-muted-foreground">Overdue items stay here until they&apos;re done.</span>
          <Button asChild size="sm" onClick={() => setOpen(false)}>
            <Link href="/tasks">
              <PhoneCall /> Start my work <ArrowRight />
            </Link>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
