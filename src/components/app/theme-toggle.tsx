"use client"

import { useEffect, useState } from "react"
import { flushSync } from "react-dom"
import { Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/** Switches theme with a circular reveal from the click point (View Transitions API), falling back to a cross-fade. */
export function useThemeSwitch() {
  const { resolvedTheme, setTheme } = useTheme()
  const toggle = (e?: { clientX: number; clientY: number }) => {
    const next = resolvedTheme === "dark" ? "light" : "dark"
    const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (!doc.startViewTransition || reduce) {
      document.documentElement.classList.add("theme-fade")
      setTheme(next)
      window.setTimeout(() => document.documentElement.classList.remove("theme-fade"), 350)
      return
    }
    const x = e?.clientX ?? window.innerWidth - 40
    const y = e?.clientY ?? 28
    const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
    const t = doc.startViewTransition(() => {
      flushSync(() => setTheme(next))
    })
    t.ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 520, easing: "cubic-bezier(0.22, 1, 0.36, 1)", pseudoElement: "::view-transition-new(root)" },
      )
    })
  }
  return { isDark: resolvedTheme === "dark", toggle }
}

export function ThemeToggle({ className }: { className?: string }) {
  const { isDark, toggle } = useThemeSwitch()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  return (
    <Button variant="ghost" size="icon" className={cn("relative size-8", className)} onClick={(e) => toggle(e)} aria-label="Toggle dark mode">
      <Sun className={cn("absolute size-4 transition-all duration-500", mounted && isDark ? "scale-0 -rotate-90 opacity-0" : "scale-100 rotate-0 opacity-100")} />
      <Moon className={cn("absolute size-4 transition-all duration-500", mounted && isDark ? "scale-100 rotate-0 opacity-100" : "scale-0 rotate-90 opacity-0")} />
    </Button>
  )
}
