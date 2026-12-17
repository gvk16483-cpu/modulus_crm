"use client"

import Link from "next/link"
import { ArrowUpRight } from "lucide-react"
import CountUp from "@/components/reactbits/CountUp"
import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"

export type Stat = {
  label: string
  value: number
  hint?: string
  href?: string
  tone?: "default" | "danger" | "brand" | "success"
  suffix?: string
}

const DOT = {
  default: "bg-muted-foreground/40",
  danger: "bg-rose-500",
  brand: "bg-brand",
  success: "bg-emerald-500",
}

function Cell({ label, value, hint, href, tone = "default", suffix }: Stat) {
  const alert = tone === "danger" && value > 0
  const inner = (
    <>
      <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <span className={cn("size-1.5 rounded-full", tone === "danger" && !value ? DOT.default : DOT[tone])} />
        {label}
        {href && <ArrowUpRight className="ml-auto size-3.5 opacity-0 transition-all group-hover/cell:translate-x-0.5 group-hover/cell:-translate-y-0.5 group-hover/cell:opacity-100" />}
      </div>
      <div className={cn("mt-2 text-3xl font-semibold tracking-tight tabular-nums", alert && "text-rose-600 dark:text-rose-400")}>
        <CountUp to={value} duration={0.8} trigger="load" />
        {suffix}
      </div>
      <div className="mt-1 h-4 truncate text-xs text-muted-foreground">{hint}</div>
    </>
  )
  const cls = "group/cell block px-5 py-4 transition-colors"
  return href ? (
    <Link href={href} className={cn(cls, "hover:bg-muted/50 focus-visible:bg-muted/60 focus-visible:outline-none")}>
      {inner}
    </Link>
  ) : (
    <div className={cls}>{inner}</div>
  )
}

/** A single card split into KPI cells, like the stats strips in shadcn blocks. */
export function StatStrip({ stats }: { stats: Stat[] }) {
  const n = stats.length
  const cols =
    n <= 2 ? "sm:grid-cols-2" : n === 3 ? "sm:grid-cols-3" : n === 4 ? "sm:grid-cols-4" : n === 5 ? "sm:grid-cols-3 xl:grid-cols-5" : n === 6 ? "sm:grid-cols-3 xl:grid-cols-6" : "sm:grid-cols-4"
  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div
        className={cn(
          "grid grid-cols-2 divide-border [&>*]:border-b [&>*]:border-r",
          "-mb-px -mr-px",
          cols,
        )}
      >
        {stats.map((s) => (
          <Cell key={s.label} {...s} />
        ))}
      </div>
    </Card>
  )
}

/** Kept for single KPI use elsewhere. */
export function StatCard(props: Stat) {
  return <StatStrip stats={[props]} />
}
