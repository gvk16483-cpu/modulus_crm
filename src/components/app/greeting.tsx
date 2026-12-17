"use client"

import ShinyText from "@/components/reactbits/ShinyText"
import { greeting, fmtDate, todayIST } from "@/lib/format"

export function Greeting({ name, subtitle, roles }: { name: string; subtitle: string; roles: string[] }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="text-sm text-muted-foreground">{fmtDate(todayIST(), { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
          {greeting()},{" "}
          <ShinyText text={name} color="var(--foreground)" shineColor="#F5A70B" speed={3.2} className="font-semibold" />
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {roles.map((r) => (
          <span key={r} className="rounded-full border bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground">
            {r}
          </span>
        ))}
      </div>
    </div>
  )
}
