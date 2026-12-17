import { Check } from "lucide-react"
import { STAGES } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Stage } from "@/lib/types"

const FLOW: Stage[] = ["new", "visited", "counseling", "mset", "decision", "admitted"]

export function StageStepper({ stage }: { stage: Stage }) {
  const lost = stage === "not_admitted"
  const idx = lost ? -1 : FLOW.indexOf(stage)
  return (
    <div className="overflow-x-auto">
      <ol className="flex min-w-max items-center gap-1 rounded-xl border bg-card p-1.5">
        {FLOW.map((s, i) => {
          const done = i < idx
          const current = i === idx
          const label = STAGES.find((x) => x.code === s)?.label ?? s
          return (
            <li key={s} className="flex items-center gap-1">
              <span
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                  current && "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950",
                  done && "text-foreground",
                  !current && !done && "text-muted-foreground/70",
                )}
              >
                {done ? (
                  <Check className="size-3.5 text-emerald-600" />
                ) : (
                  <span className={cn("grid size-4 place-items-center rounded-full text-[10px] tabular", current ? "bg-brand text-zinc-950" : "ring-1 ring-border")}>{i + 1}</span>
                )}
                {label}
              </span>
              {i < FLOW.length - 1 && <span className={cn("h-px w-4", i < idx ? "bg-emerald-500/60" : "bg-border")} />}
            </li>
          )
        })}
        {lost && <li className="ml-2 rounded-lg bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-400">Not admitted</li>}
      </ol>
    </div>
  )
}
