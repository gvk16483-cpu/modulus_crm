import type { Interest, RoleCode, Stage } from "./types"

const TZ = "Asia/Kolkata"

export function todayIST(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date())
}

export function addDaysISO(iso: string, days: number) {
  const d = new Date(iso + "T00:00:00Z")
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Next working day on/after `iso` (Sundays skipped). */
export function workingDay(iso: string) {
  const d = new Date(iso + "T00:00:00Z")
  while (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

export function isSunday(iso: string) {
  return new Date(iso + "T00:00:00Z").getUTCDay() === 0
}

export function fmtDate(iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) {
  if (!iso) return "—"
  const d = iso.length === 10 ? new Date(iso + "T00:00:00+05:30") : new Date(iso)
  return new Intl.DateTimeFormat("en-IN", { timeZone: TZ, ...opts }).format(d)
}

export function fmtDateTime(iso: string | null | undefined) {
  if (!iso) return "—"
  return new Intl.DateTimeFormat("en-IN", { timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso))
}

export function fmtTime(t: string | null | undefined) {
  if (!t) return null
  const [h, m] = t.split(":").map(Number)
  const ampm = h >= 12 ? "PM" : "AM"
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${ampm}`
}

export function relativeDay(iso: string | null | undefined) {
  if (!iso) return "—"
  const today = todayIST()
  const diff = Math.round((Date.parse(iso + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86400000)
  if (diff === 0) return "Today"
  if (diff === 1) return "Tomorrow"
  if (diff === -1) return "Yesterday"
  if (diff < 0) return `${-diff} days overdue`
  if (diff < 7) return fmtDate(iso, { weekday: "long" })
  return fmtDate(iso)
}

export function timeAgo(iso: string | null | undefined) {
  if (!iso) return "never"
  const s = Math.round((Date.now() - Date.parse(iso)) / 1000)
  if (s < 60) return "just now"
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`
  return fmtDate(iso)
}

export function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-IN", { timeZone: TZ, hour: "numeric", hour12: false }).format(new Date()))
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"
}

export function initials(name: string | null | undefined) {
  if (!name) return "?"
  return name.replace(/^(dr|mr|mrs|ms)\.?\s+/i, "").split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("")
}

export const INTEREST: Record<Interest, { label: string; dot: string; chip: string }> = {
  interested: { label: "Interested", dot: "bg-emerald-500", chip: "bg-emerald-500/10 text-emerald-700 ring-emerald-500/20 dark:text-emerald-400" },
  undecided: { label: "Undecided", dot: "bg-amber-500", chip: "bg-amber-500/10 text-amber-700 ring-amber-500/25 dark:text-amber-400" },
  not_interested: { label: "Not interested", dot: "bg-rose-500", chip: "bg-rose-500/10 text-rose-700 ring-rose-500/20 dark:text-rose-400" },
}

export const STAGES: { code: Stage; label: string }[] = [
  { code: "new", label: "New enquiry" },
  { code: "visited", label: "Campus visit" },
  { code: "counseling", label: "Counseling" },
  { code: "mset", label: "MSET" },
  { code: "decision", label: "Decision" },
  { code: "admitted", label: "Admitted" },
  { code: "not_admitted", label: "Not admitted" },
]
export const stageLabel = (s: Stage | null | undefined) => STAGES.find((x) => x.code === s)?.label ?? "—"

export const ROLE_LABEL: Record<RoleCode, string> = {
  super_admin: "Super Admin",
  director: "Director",
  center_head: "Center Head",
  counselor: "Admission Counselor",
  front_office: "Front Office",
  telecaller: "Telecaller",
  edp: "EDP",
  accounts: "Accounts",
}

export function classLabel(n: number | null | undefined) {
  return n ? `Class ${n}` : null
}

export function phoneHref(p: string | null | undefined) {
  if (!p) return undefined
  const digits = p.replace(/\D/g, "").slice(-10)
  return `tel:+91${digits}`
}

export function whatsappHref(p: string | null | undefined) {
  if (!p) return undefined
  const digits = p.replace(/\D/g, "").slice(-10)
  return `https://wa.me/91${digits}`
}

export function prettyPhone(p: string | null | undefined) {
  if (!p) return ""
  const d = p.replace(/\D/g, "").slice(-10)
  return d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : p
}
