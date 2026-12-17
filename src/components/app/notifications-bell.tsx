"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { Bell, CheckCheck } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { createClient } from "@/lib/supabase/client"
import { markNotificationsRead } from "@/lib/actions/admissions"
import { timeAgo } from "@/lib/format"
import { cn } from "@/lib/utils"

type N = { id: string; kind: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string }

const TONE: Record<string, string> = {
  escalation: "bg-rose-500",
  interest_drop: "bg-rose-500",
  dnc: "bg-rose-500",
  enquiry_unassigned: "bg-amber-500",
  task_assigned: "bg-sky-500",
  enquiry_assigned: "bg-brand",
  interest_change: "bg-emerald-500",
}

export function NotificationsBell({ staffId, initialUnread }: { staffId: string; initialUnread: number }) {
  const [items, setItems] = useState<N[]>([])
  const [unread, setUnread] = useState(initialUnread)
  const [open, setOpen] = useState(false)
  const supabase = useRef(createClient())

  const load = useCallback(async () => {
    const { data } = await supabase.current
      .from("notifications")
      .select("id, kind, title, body, link, read_at, created_at")
      .eq("recipient_id", staffId)
      .order("created_at", { ascending: false })
      .limit(30)
    setItems((data as N[]) ?? [])
    setUnread(((data as N[]) ?? []).filter((n) => !n.read_at).length)
  }, [staffId])

  useEffect(() => {
    const t = setInterval(load, 60_000)
    return () => clearInterval(t)
  }, [load])

  useEffect(() => {
    if (open) load()
  }, [open, load])

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative size-9" aria-label="Notifications">
          <Bell className="size-[18px]" />
          {unread > 0 && (
            <span className="absolute top-1.5 right-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand px-1 text-[10px] font-semibold text-zinc-950 tabular">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,380px)] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <span className="text-sm font-semibold">Notifications</span>
          {unread > 0 && (
            <button
              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              onClick={async () => {
                await markNotificationsRead()
                load()
              }}
            >
              <CheckCheck className="size-3.5" /> Mark all read
            </button>
          )}
        </div>
        <ScrollArea className="max-h-[60vh]">
          {items.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">You&apos;re all caught up.</p>
          ) : (
            <ul className="divide-y">
              {items.map((n) => (
                <li key={n.id}>
                  <Link
                    href={n.link ?? "#"}
                    onClick={() => {
                      setOpen(false)
                      if (!n.read_at) markNotificationsRead([n.id]).then(load)
                    }}
                    className={cn("flex gap-3 px-4 py-3 transition-colors hover:bg-muted/60", !n.read_at && "bg-brand-soft/40")}
                  >
                    <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : (TONE[n.kind] ?? "bg-zinc-400"))} />
                    <div className="grid min-w-0 gap-0.5">
                      <span className="text-sm leading-snug font-medium">{n.title}</span>
                      {n.body && <span className="line-clamp-2 text-xs text-muted-foreground">{n.body}</span>}
                      <span className="text-[11px] text-muted-foreground/80">{timeAgo(n.created_at)}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  )
}
