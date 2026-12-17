import { cn } from "@/lib/utils"
import { INTEREST } from "@/lib/format"
import type { Interest } from "@/lib/types"

export function InterestDot({ level, className }: { level: Interest | null | undefined; className?: string }) {
  return <span className={cn("inline-block size-2 shrink-0 rounded-full", level ? INTEREST[level].dot : "bg-zinc-300 dark:bg-zinc-600", className)} />
}

export function InterestBadge({ level, className }: { level: Interest | null | undefined; className?: string }) {
  if (!level)
    return (
      <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs text-muted-foreground ring-1 ring-border", className)}>
        <InterestDot level={null} /> Not yet known
      </span>
    )
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1", INTEREST[level].chip, className)}>
      <InterestDot level={level} /> {INTEREST[level].label}
    </span>
  )
}
