"use client"

import * as React from "react"
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { addDaysISO, fmtDate, todayIST, workingDay } from "@/lib/format"
import { cn } from "@/lib/utils"

const WEEK = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]
const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10)

/**
 * Date field that opens a small calendar. Values are ISO dates (yyyy-mm-dd) in IST.
 * Sundays can be disabled, and quick picks sit above the month grid.
 */
export function DatePicker({
  value,
  onChange,
  min,
  max,
  noSundays = false,
  quick,
  placeholder = "Pick a date",
  className,
  id,
  "aria-label": ariaLabel,
}: {
  value: string
  onChange: (v: string) => void
  min?: string
  max?: string
  noSundays?: boolean
  quick?: number[] | false
  placeholder?: string
  className?: string
  id?: string
  "aria-label"?: string
}) {
  const [open, setOpen] = React.useState(false)
  const base = value || min || todayIST()
  const [cursor, setCursor] = React.useState(() => ({ y: +base.slice(0, 4), m: +base.slice(5, 7) - 1 }))
  const [dir, setDir] = React.useState(0)

  React.useEffect(() => {
    if (!open) return
    const b = value || min || todayIST()
    // eslint-disable-next-line react-hooks/set-state-in-effect -- jump to the selected month when the calendar opens
    setCursor({ y: +b.slice(0, 4), m: +b.slice(5, 7) - 1 })
  }, [open, value, min])

  const today = todayIST()
  const first = new Date(Date.UTC(cursor.y, cursor.m, 1))
  const lead = (first.getUTCDay() + 6) % 7
  const days = new Date(Date.UTC(cursor.y, cursor.m + 1, 0)).getUTCDate()
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => iso(cursor.y, cursor.m, i + 1))]
  const disabled = (d: string) => (min ? d < min : false) || (max ? d > max : false) || (noSundays && new Date(d + "T00:00:00Z").getUTCDay() === 0)
  const move = (n: number) => {
    setDir(n)
    setCursor((c) => {
      const d = new Date(Date.UTC(c.y, c.m + n, 1))
      return { y: d.getUTCFullYear(), m: d.getUTCMonth() }
    })
  }
  const pick = (d: string) => {
    onChange(d)
    setOpen(false)
  }
  const quickOpts = quick === false ? [] : (quick ?? [0, 1, 2, 7]).map((n) => {
    const d = addDaysISO(today, n)
    return { n, d: noSundays ? workingDay(d) : d }
  })
  const quickLabel = (n: number) => (n === 0 ? "Today" : n === 1 ? "Tomorrow" : n === 7 ? "Next week" : `In ${n} days`)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          aria-label={ariaLabel}
          className={cn(
            "flex h-10 w-full items-center gap-2 rounded-md border border-input bg-transparent px-3 text-left text-sm shadow-xs transition-[color,box-shadow,border-color] outline-none hover:border-foreground/25 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[state=open]:border-ring data-[state=open]:ring-[3px] data-[state=open]:ring-ring/30 dark:bg-input/30",
            className,
          )}
        >
          <CalendarDays className="size-4 text-muted-foreground" />
          {value ? <span>{fmtDate(value, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</span> : <span className="text-muted-foreground">{placeholder}</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[296px] p-3">
        {quickOpts.length > 0 && (
          <div className="mb-3 grid grid-cols-2 gap-1.5">
            {quickOpts
              .filter((q, i) => quickOpts.findIndex((x) => x.d === q.d) === i && !disabled(q.d))
              .map((q) => (
                <button
                  key={q.n}
                  type="button"
                  onClick={() => pick(q.d)}
                  className={cn(
                    "flex items-center justify-between rounded-md border px-2.5 py-1.5 text-xs transition-colors",
                    value === q.d ? "border-foreground bg-foreground text-background" : "hover:bg-muted",
                  )}
                >
                  <span className="font-medium">{quickLabel(q.n)}</span>
                  <span className="opacity-60">{fmtDate(q.d, { weekday: "short", day: "numeric" })}</span>
                </button>
              ))}
          </div>
        )}
        <div className="mb-2 flex items-center justify-between">
          <button type="button" onClick={() => move(-1)} className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground" aria-label="Previous month">
            <ChevronLeft className="size-4" />
          </button>
          <span className="text-sm font-medium">{new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(first)}</span>
          <button type="button" onClick={() => move(1)} className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground" aria-label="Next month">
            <ChevronRight className="size-4" />
          </button>
        </div>
        <div className="grid grid-cols-7 text-center text-[11px] text-muted-foreground">
          {WEEK.map((w) => (
            <span key={w} className={cn("py-1", noSundays && w === "Su" && "opacity-40")}>{w}</span>
          ))}
        </div>
        <div
          key={`${cursor.y}-${cursor.m}`}
          className={cn("grid grid-cols-7 gap-0.5 animate-in fade-in-0 duration-200 motion-reduce:animate-none", dir > 0 && "slide-in-from-right-2", dir < 0 && "slide-in-from-left-2")}
        >
          {cells.map((d, i) =>
            d ? (
              <button
                key={d}
                type="button"
                disabled={disabled(d)}
                onClick={() => pick(d)}
                className={cn(
                  "relative grid aspect-square place-items-center rounded-md text-sm tabular transition-colors",
                  "hover:bg-muted disabled:pointer-events-none disabled:text-muted-foreground/40",
                  d === today && "font-semibold text-amber-600 dark:text-brand",
                  d === value && "bg-foreground text-background hover:bg-foreground",
                )}
              >
                {+d.slice(8)}
              </button>
            ) : (
              <span key={`e${i}`} />
            ),
          )}
        </div>
        {noSundays && <p className="mt-2 text-[11px] text-muted-foreground">Sundays are off.</p>}
      </PopoverContent>
    </Popover>
  )
}
