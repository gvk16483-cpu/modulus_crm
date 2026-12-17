"use client"

import { greeting, fmtDate, todayIST } from "@/lib/format"
import { PageHeader } from "./page-header"

export function Greeting({ name, subtitle, roles }: { name: string; subtitle: string; roles: string[] }) {
  return (
    <PageHeader
      eyebrow={fmtDate(todayIST(), { weekday: "long", day: "numeric", month: "long" })}
      title={`${greeting()}, ${name}`}
      description={subtitle}
      actions={roles.map((r) => (
        <span key={r} className="rounded-md border bg-card px-2 py-0.5 text-xs font-medium text-muted-foreground">
          {r}
        </span>
      ))}
    />
  )
}
