"use client"

import Link from "next/link"
import { useTheme } from "next-themes"
import SpotlightCard from "@/components/reactbits/SpotlightCard"
import CountUp from "@/components/reactbits/CountUp"
import { cn } from "@/lib/utils"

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
  const { resolvedTheme } = useTheme()
  const body = (
    <SpotlightCard
      theme={resolvedTheme === "dark" ? "dark" : "light"}
      spotlightColor={tone === "danger" ? "rgba(244,63,94,0.35)" : "rgba(245,167,11,0.4)"}
      className="h-full !rounded-xl !p-4 sm:!p-5"
    >
      <div className="relative z-[2] flex h-full flex-col gap-3">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <span
          className={cn(
            "text-3xl font-semibold tracking-tight tabular",
            tone === "danger" && value > 0 && "text-rose-600 dark:text-rose-400",
            tone === "brand" && "text-amber-600 dark:text-brand",
            tone === "success" && "text-emerald-600 dark:text-emerald-400",
          )}
        >
          <CountUp to={value} duration={0.9} trigger="load" />
          {suffix}
        </span>
        {hint && <span className="mt-auto text-xs text-muted-foreground">{hint}</span>}
      </div>
    </SpotlightCard>
  )
  return href ? (
    <Link href={href} className="block rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
      {body}
    </Link>
  ) : (
    body
  )
}
