"use client"

import { useEffect, useState } from "react"
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from "motion/react"
import { Check, Phone, PhoneCall, Sparkles } from "lucide-react"

const CALLS = [
  { name: "Aditya Reddy", meta: "JEE · Class 11", time: "10:30", dot: "bg-emerald-400" },
  { name: "Ananya Sharma", meta: "Foundation · Class 9", time: "11:15", dot: "bg-amber-400" },
  { name: "Harsha Varma", meta: "NEET · Class 11", time: "12:00", dot: "bg-emerald-400" },
  { name: "Sai Krishna", meta: "JEE · Hostel", time: "14:30", dot: "bg-zinc-500" },
]

const TOASTS = [
  { title: "Follow-up logged", body: "Aditya · Interested", tone: "text-emerald-400" },
  { title: "Visit booked", body: "Harsha · Saturday 11 AM", tone: "text-sky-400" },
  { title: "Concern addressed", body: "Ananya · Fee instalments", tone: "text-violet-400" },
]

function Sparkline() {
  return (
    <svg viewBox="0 0 120 36" className="h-9 w-full">
      <defs>
        <linearGradient id="sl" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#F5A70B" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#F5A70B" stopOpacity="0" />
        </linearGradient>
      </defs>
      <motion.path
        d="M0 30 L15 26 L30 28 L45 20 L60 22 L75 14 L90 16 L105 8 L120 6"
        fill="none"
        stroke="#F5A70B"
        strokeWidth="1.75"
        strokeLinecap="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1.6, ease: "easeInOut", delay: 0.6 }}
      />
      <motion.path d="M0 30 L15 26 L30 28 L45 20 L60 22 L75 14 L90 16 L105 8 L120 6 L120 36 L0 36Z" fill="url(#sl)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.4, duration: 0.8 }} />
    </svg>
  )
}

export function ProductShowcase() {
  const [done, setDone] = useState(0)
  const [toast, setToast] = useState(0)
  const mx = useMotionValue(0)
  const my = useMotionValue(0)
  const rx = useSpring(useTransform(my, [-0.5, 0.5], [6, -6]), { stiffness: 120, damping: 20 })
  const ry = useSpring(useTransform(mx, [-0.5, 0.5], [-8, 8]), { stiffness: 120, damping: 20 })

  useEffect(() => {
    const id = window.setInterval(() => {
      setDone((d) => (d >= CALLS.length ? 0 : d + 1))
      setToast((t) => (t + 1) % TOASTS.length)
    }, 2600)
    return () => window.clearInterval(id)
  }, [])

  return (
    <div
      className="relative flex h-full items-center justify-center [perspective:1400px]"
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        mx.set((e.clientX - r.left) / r.width - 0.5)
        my.set((e.clientY - r.top) / r.height - 0.5)
      }}
      onMouseLeave={() => {
        mx.set(0)
        my.set(0)
      }}
    >
      <motion.div style={{ rotateX: rx, rotateY: ry, transformStyle: "preserve-3d" }} className="relative w-[380px]">
        {/* Call queue */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 shadow-2xl shadow-black/50 backdrop-blur-xl"
        >
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-medium text-white">
              <PhoneCall className="size-4 text-white/60" /> Today&apos;s calls
            </div>
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white/70 tabular-nums">
              {Math.min(done, CALLS.length)}/{CALLS.length} done
            </span>
          </div>
          <div className="mb-3 h-1 overflow-hidden rounded-full bg-white/10">
            <motion.div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-amber-300" animate={{ width: `${(Math.min(done, CALLS.length) / CALLS.length) * 100}%` }} transition={{ type: "spring", stiffness: 80, damping: 18 }} />
          </div>
          <ul className="space-y-1.5">
            {CALLS.map((c, i) => {
              const isDone = i < done
              return (
                <motion.li key={c.name} layout className="flex items-center gap-3 rounded-xl px-2 py-2 transition-colors" style={{ background: i === done ? "rgba(255,255,255,0.06)" : "transparent" }}>
                  <span className="relative grid size-8 shrink-0 place-items-center rounded-full bg-white/10 text-[11px] font-semibold text-white/80">
                    {c.name.split(" ").map((w) => w[0]).join("")}
                    <span className={`absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-[#141416] ${c.dot}`} />
                  </span>
                  <div className="grid min-w-0 flex-1">
                    <span className={`truncate text-sm transition-colors ${isDone ? "text-white/40 line-through decoration-white/30" : "text-white"}`}>{c.name}</span>
                    <span className="truncate text-[11px] text-white/45">{c.meta}</span>
                  </div>
                  <AnimatePresence mode="wait" initial={false}>
                    {isDone ? (
                      <motion.span key="d" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="grid size-6 place-items-center rounded-full bg-emerald-500/20 text-emerald-400">
                        <Check className="size-3.5" />
                      </motion.span>
                    ) : i === done ? (
                      <motion.span key="c" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-1 rounded-full bg-amber-400 px-2 py-1 text-[10px] font-semibold text-zinc-950">
                        <Phone className="size-3" /> Call
                      </motion.span>
                    ) : (
                      <motion.span key="t" className="text-[11px] text-white/40 tabular-nums">{c.time}</motion.span>
                    )}
                  </AnimatePresence>
                </motion.li>
              )
            })}
          </ul>
        </motion.div>

        {/* Conversion card, floating behind-right */}
        <motion.div
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0, y: [0, -6, 0] }}
          transition={{ opacity: { delay: 0.35, duration: 0.6 }, x: { delay: 0.35, duration: 0.6 }, y: { duration: 6, repeat: Infinity, ease: "easeInOut" } }}
          style={{ translateZ: 60 }}
          className="absolute -top-24 -right-14 w-44 rounded-2xl border border-white/10 bg-[#161618]/90 p-3.5 shadow-xl shadow-black/50 backdrop-blur-xl"
        >
          <div className="text-[11px] text-white/50">Conversion this month</div>
          <div className="mt-0.5 text-2xl font-semibold tracking-tight text-white tabular-nums">38%</div>
          <Sparkline />
        </motion.div>

        {/* Live toast, floating bottom-left */}
        <div className="absolute -bottom-10 -left-14 w-60" style={{ transform: "translateZ(90px)" }}>
          <AnimatePresence mode="wait">
            <motion.div
              key={toast}
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#1b1b1e]/95 px-3 py-2.5 shadow-xl shadow-black/60 backdrop-blur-xl"
            >
              <span className="grid size-8 place-items-center rounded-lg bg-white/5">
                <Sparkles className={`size-4 ${TOASTS[toast].tone}`} />
              </span>
              <div className="grid">
                <span className="text-xs font-medium text-white">{TOASTS[toast].title}</span>
                <span className="text-[11px] text-white/50">{TOASTS[toast].body}</span>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  )
}
