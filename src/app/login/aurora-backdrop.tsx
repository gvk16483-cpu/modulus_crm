"use client"

import Aurora from "@/components/reactbits/Aurora"

export function AuroraBackdrop() {
  return (
    <div className="pointer-events-none absolute inset-0">
      <Aurora colorStops={["#F5A70B", "#7a4a00", "#F5A70B"]} amplitude={1.1} blend={0.55} speed={0.6} opacity={0.85} />
      <div className="absolute inset-0 bg-gradient-to-t from-[#0d0d0f] via-[#0d0d0f]/60 to-transparent" />
    </div>
  )
}
