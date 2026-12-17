"use client"

import Link from "next/link"
import { ArrowUpRight } from "lucide-react"
import CountUp from "@/components/reactbits/CountUp"
import { Card, CardAction, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { cn } from "@/lib/utils"

const TONE = {
  default: "",
  danger: "text-rose-600 dark:text-rose-400",
  brand: "text-amber-600 dark:text-brand",
  success: "text-emerald-600 dark:text-emerald-400",
}

export function StatCard({
  label,
  value,
  hint,
  href,
  tone = "default",
  suffix,
}: {
  label: string
  value: number
  hint?: string
  href?: string
  tone?: "default" | "danger" | "brand" | "success"
  suffix?: string
}) {
  const body = (
    <Card className="@container/card h-full gap-4 bg-gradient-to-t from-primary/[0.03] to-card shadow-xs transition-all duration-200 group-hover/stat:-translate-y-0.5 group-hover/stat:shadow-md dark:bg-card dark:from-transparent">
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className={cn("text-3xl font-semibold tracking-tight tabular-nums", tone !== "default" && (tone !== "danger" || value > 0) && TONE[tone])}>
          <CountUp to={value} duration={0.9} trigger="load" />
          {suffix}
        </CardTitle>
        {href && (
          <CardAction>
            <span className="grid size-7 place-items-center rounded-md border text-muted-foreground transition-colors group-hover/stat:bg-muted group-hover/stat:text-foreground">
              <ArrowUpRight className="size-3.5" />
            </span>
          </CardAction>
        )}
      </CardHeader>
      {hint && <CardFooter className="text-sm text-muted-foreground">{hint}</CardFooter>}
    </Card>
  )
  return href ? (
    <Link href={href} className="group/stat block rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
      {body}
    </Link>
  ) : (
    body
  )
}
