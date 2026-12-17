"use client"

import { useEffect, useRef } from "react"
import { cn } from "@/lib/utils"

/**
 * Magnetic dot field. A grid of dots that is pulled toward the cursor, swells
 * and warms to the brand amber near it, then springs back when the cursor leaves.
 * Canvas-based, theme-aware (dots use the surrounding text colour), pauses when idle or off-screen,
 * and stays still for people who prefer reduced motion.
 *
 * Usage: put it as the first child of a `relative` container.
 *   <MagneticField className="absolute inset-0" />
 */
export function MagneticField({
  className,
  gap = 26,
  radius = 170,
  strength = 0.38,
  accent = "245,167,11",
  baseAlpha = 0.16,
}: {
  className?: string
  /** distance between dots, px */
  gap?: number
  /** how far the cursor's pull reaches, px */
  radius?: number
  /** 0..1, how far dots travel toward the cursor */
  strength?: number
  /** "r,g,b" of the colour dots take on near the cursor */
  accent?: string
  /** opacity of resting dots; 0 shows dots only around the cursor */
  baseAlpha?: number
}) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches

    type Dot = { ox: number; oy: number; x: number; y: number; vx: number; vy: number }
    let dots: Dot[] = []
    let w = 0
    let h = 0
    let dpr = 1
    let base = "120,120,120"
    const mouse = { x: -9999, y: -9999, active: false }
    let raf = 0
    let running = false
    let visible = true

    const readColour = () => {
      // Dots follow the text colour of whatever surface the field sits on.
      const c = getComputedStyle(canvas).color
      const m = c.startsWith("rgb") ? c.match(/[\d.]+/g) : null
      base = m && m.length >= 3 ? `${m[0]},${m[1]},${m[2]}` : document.documentElement.classList.contains("dark") ? "235,235,235" : "30,30,30"
    }

    const layout = () => {
      const r = canvas.getBoundingClientRect()
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = r.width
      h = r.height
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      dots = []
      const cols = Math.ceil(w / gap) + 1
      const rows = Math.ceil(h / gap) + 1
      const offX = (w - (cols - 1) * gap) / 2
      const offY = (h - (rows - 1) * gap) / 2
      for (let i = 0; i < cols; i++)
        for (let j = 0; j < rows; j++) {
          const x = offX + i * gap
          const y = offY + j * gap
          dots.push({ ox: x, oy: y, x, y, vx: 0, vy: 0 })
        }
    }

    const draw = () => {
      ctx.clearRect(0, 0, w, h)
      let moving = false
      for (const d of dots) {
        let tx = d.ox
        let ty = d.oy
        if (mouse.active) {
          const dx = mouse.x - d.ox
          const dy = mouse.y - d.oy
          const dist = Math.hypot(dx, dy)
          if (dist < radius) {
            const t = 1 - dist / radius
            const pull = t * t * strength
            tx = d.ox + dx * pull
            ty = d.oy + dy * pull
          }
        }
        // spring toward target
        d.vx = (d.vx + (tx - d.x) * 0.12) * 0.78
        d.vy = (d.vy + (ty - d.y) * 0.12) * 0.78
        d.x += d.vx
        d.y += d.vy
        if (Math.abs(d.vx) > 0.01 || Math.abs(d.vy) > 0.01) moving = true

        const near = mouse.active ? Math.max(0, 1 - Math.hypot(mouse.x - d.x, mouse.y - d.y) / radius) : 0
        if (near <= 0.05 && baseAlpha <= 0) continue
        const size = 1 + near * 1.6
        ctx.fillStyle = near > 0.05 ? `rgba(${accent},${Math.max(baseAlpha, 0.25 + near * 0.75)})` : `rgba(${base},${baseAlpha})`
        ctx.beginPath()
        ctx.arc(d.x, d.y, size, 0, Math.PI * 2)
        ctx.fill()
      }
      // keep animating only while dots are still settling; a pointer move restarts it
      if (moving && visible && !reduce) raf = requestAnimationFrame(draw)
      else running = false
    }

    const kick = () => {
      if (running || reduce) return
      running = true
      raf = requestAnimationFrame(draw)
    }

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return
      const r = canvas.getBoundingClientRect()
      const x = e.clientX - r.left
      const y = e.clientY - r.top
      mouse.active = x >= -radius && y >= -radius && x <= w + radius && y <= h + radius
      mouse.x = x
      mouse.y = y
      kick()
    }
    const onLeave = () => {
      mouse.active = false
      kick()
    }

    // one-off repaint that never starts a second animation loop
    const paint = () => {
      if (running) return
      running = true
      draw()
    }

    readColour()
    layout()
    paint()

    const ro = new ResizeObserver(() => {
      layout()
      paint()
    })
    ro.observe(canvas)
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
      if (visible) kick()
    })
    io.observe(canvas)
    // re-read colours when the theme class flips
    const mo = new MutationObserver(() => {
      readColour()
      paint()
    })
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })

    window.addEventListener("pointermove", onMove, { passive: true })
    document.documentElement.addEventListener("pointerleave", onLeave)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      mo.disconnect()
      window.removeEventListener("pointermove", onMove)
      document.documentElement.removeEventListener("pointerleave", onLeave)
    }
  }, [gap, radius, strength, accent, baseAlpha])

  return <canvas ref={ref} aria-hidden className={cn("pointer-events-none size-full", className)} />
}
