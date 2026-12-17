"use client"

import * as React from "react"

/**
 * One listener for the whole app: feeds the cursor position to the card under it
 * as --mx/--my so the CSS spotlight in globals.css can follow the pointer.
 */
export function SpotlightTracker() {
  React.useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    let last: HTMLElement | null = null
    let frame = 0
    let ev: PointerEvent | null = null
    const apply = () => {
      frame = 0
      if (!ev) return
      const el = (ev.target as Element | null)?.closest?.<HTMLElement>("[data-slot=card]:not([data-spotlight=off])") ?? null
      if (last && last !== el) last.removeAttribute("data-lit")
      last = el
      if (!el) return
      const r = el.getBoundingClientRect()
      el.style.setProperty("--mx", `${ev.clientX - r.left}px`)
      el.style.setProperty("--my", `${ev.clientY - r.top}px`)
      el.setAttribute("data-lit", "")
    }
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return
      ev = e
      if (!frame) frame = requestAnimationFrame(apply)
    }
    const onLeave = () => { last?.removeAttribute("data-lit"); last = null }
    document.addEventListener("pointermove", onMove, { passive: true })
    document.documentElement.addEventListener("pointerleave", onLeave)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener("pointermove", onMove)
      document.documentElement.removeEventListener("pointerleave", onLeave)
    }
  }, [])
  return null
}
