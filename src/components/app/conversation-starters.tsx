"use client"

import * as React from "react"
import Link from "next/link"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { BookOpen, Check, ChevronDown, Copy, Heart, Home, Lightbulb, MessageCircleQuestion, Target } from "lucide-react"
import type { Starter } from "@/lib/starters"
import { cn } from "@/lib/utils"

const TONE: Record<Starter["tone"], { chip: string; bar: string; icon: React.ElementType }> = {
  brand: { chip: "bg-amber-500/12 text-amber-700 dark:text-amber-300", bar: "bg-amber-500", icon: Target },
  sky: { chip: "bg-sky-500/12 text-sky-700 dark:text-sky-300", bar: "bg-sky-500", icon: BookOpen },
  emerald: { chip: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300", bar: "bg-emerald-500", icon: Home },
  violet: { chip: "bg-violet-500/12 text-violet-700 dark:text-violet-300", bar: "bg-violet-500", icon: Heart },
  rose: { chip: "bg-rose-500/12 text-rose-700 dark:text-rose-300", bar: "bg-rose-500", icon: MessageCircleQuestion },
}

const KEY = "modulus:starters-open"

export function ConversationStarters({ starters, formComplete, editHref }: { starters: Starter[]; formComplete: boolean; editHref?: string }) {
  const reduce = useReducedMotion()
  const [open, setOpen] = React.useState(true)
  const [copied, setCopied] = React.useState<string | null>(null)

  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restore the user's last choice after hydration
    if (localStorage.getItem(KEY) === "0") setOpen(false)
  }, [])
  const toggle = () =>
    setOpen((o) => {
      localStorage.setItem(KEY, o ? "0" : "1")
      return !o
    })
  const copy = async (s: Starter) => {
    await navigator.clipboard?.writeText(`${s.title}: ${s.body}`)
    setCopied(s.title)
    setTimeout(() => setCopied((c) => (c === s.title ? null : c)), 1400)
  }

  return (
    <section className="rounded-xl border bg-card">
      <button type="button" onClick={toggle} aria-expanded={open} className="flex w-full items-center gap-3 px-5 py-3.5 text-left">
        <span className="grid size-8 place-items-center rounded-lg bg-amber-500/12 text-amber-600 dark:text-amber-300">
          <Lightbulb className="size-4" />
        </span>
        <span className="grid flex-1">
          <span className="text-sm font-semibold">Conversation starters</span>
          <span className="text-xs text-muted-foreground">
            {starters.length} talking point{starters.length === 1 ? "" : "s"} for the next call, from what the family told us
          </span>
        </span>
        <ChevronDown className={cn("size-4 text-muted-foreground transition-transform duration-300", !open && "-rotate-90")} />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={reduce ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={reduce ? undefined : { height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="border-t px-5 pt-4 pb-5">
              <ul className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 xl:grid-cols-3">
                {starters.map((s, i) => {
                  const t = TONE[s.tone]
                  return (
                    <motion.li
                      key={s.title}
                      initial={reduce ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.05, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                      className="group relative flex w-[78%] shrink-0 snap-start flex-col gap-2 overflow-hidden rounded-lg border bg-background p-4 pl-5 transition-colors hover:border-foreground/20 sm:w-auto"
                    >
                      <span className={cn("absolute inset-y-0 left-0 w-1", t.bar)} />
                      <div className="flex items-center gap-2">
                        <span className={cn("grid size-6 place-items-center rounded-md", t.chip)}>
                          <t.icon className="size-3.5" />
                        </span>
                        <span className="flex-1 text-sm font-medium">{s.title}</span>
                        <button
                          type="button"
                          onClick={() => copy(s)}
                          className="grid size-7 place-items-center rounded-md text-muted-foreground opacity-60 transition-all hover:bg-muted hover:text-foreground group-hover:opacity-100"
                          aria-label={`Copy ${s.title}`}
                        >
                          {copied === s.title ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                        </button>
                      </div>
                      <p className="text-sm leading-relaxed text-muted-foreground">{s.body}</p>
                    </motion.li>
                  )
                })}
              </ul>
              {!formComplete && (
                <p className="mt-3 text-xs text-muted-foreground">
                  The enquiry form isn&apos;t complete yet.{" "}
                  {editHref && (
                    <Link href={editHref} className="font-medium text-foreground underline-offset-2 hover:underline">
                      Fill in the rest
                    </Link>
                  )}{" "}
                  for sharper talking points.
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}
