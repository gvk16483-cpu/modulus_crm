import { cn } from "@/lib/utils"

/** The Modulus "M" mark: two white pillars and amber chevrons. */
export function BrandMark({ className, pillar = "currentColor" }: { className?: string; pillar?: string }) {
  return (
    <svg viewBox="0 0 360 276" className={cn("size-8", className)} aria-hidden="true">
      <rect x="25" y="17" width="22" height="241" fill={pillar} />
      <rect x="313" y="17" width="22" height="241" fill={pillar} />
      <g fill="#F5A70B">
        <polygon points="82,18 172,140 172,205 82,85" />
        <polygon points="278,18 188,140 188,205 278,85" />
        <polygon points="82,165 160,258 82,258" />
        <polygon points="278,165 200,258 278,258" />
      </g>
    </svg>
  )
}

export function BrandLockup({ className, subtitle = "Admissions CRM" }: { className?: string; subtitle?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <div className="grid size-9 place-items-center rounded-lg bg-zinc-950 text-white ring-1 ring-white/10">
        <BrandMark className="size-6" pillar="#fff" />
      </div>
      <div className="grid leading-tight">
        <span className="text-[15px] font-semibold tracking-[0.14em] text-brand">MODULUS</span>
        <span className="text-[11px] text-muted-foreground">{subtitle}</span>
      </div>
    </div>
  )
}
