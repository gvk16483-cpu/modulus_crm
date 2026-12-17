import type { EnquiryRow } from "./types"

export type Starter = { title: string; body: string; tone: "brand" | "sky" | "emerald" | "violet" | "rose" }

/** Deterministic talking points from what the family told us. No AI needed. */
export function conversationStarters(e: EnquiryRow, opts: { boardLabel?: string | null; sourceLabel?: string | null; pendingConcerns?: number }): Starter[] {
  const s: Starter[] = []
  const course = e.course_code
  if (e.present_class && e.admission_class && e.admission_class > e.present_class) {
    s.push({
      title: "Academic transition",
      body: `Moving from Class ${e.present_class}${opts.boardLabel ? ` ${opts.boardLabel}` : ""} to Class ${e.admission_class}${course === "JEE" || course === "NEET" ? ` with integrated ${course} preparation` : ""}. Ask how the student is handling the current syllabus.`,
      tone: "sky",
    })
  }
  if (course === "JEE") s.push({ title: "IIT-JEE", body: "Talk about faculty, results, batch structure and how JEE prep fits alongside the board syllabus over two years.", tone: "brand" })
  if (course === "NEET") s.push({ title: "NEET", body: "Talk about medical entrance preparation, biology faculty, test series and past NEET results.", tone: "brand" })
  if (course === "FOUNDATION") s.push({ title: "Foundation", body: "Focus on conceptual learning now and long-term readiness for JEE / NEET / Olympiads.", tone: "brand" })
  if (course === "OLYMPIAD") s.push({ title: "Olympiads", body: "Ask which Olympiads the student has tried and their scores so far.", tone: "brand" })
  if (e.board && ["ssc", "icse", "igcse", "ib"].includes(e.board) && (course === "JEE" || course === "NEET"))
    s.push({ title: "Curriculum shift", body: `Coming from ${opts.boardLabel ?? e.board.toUpperCase()}. Explain how we bridge gaps with the NCERT-based syllabus.`, tone: "violet" })
  if (e.school_name) s.push({ title: "Current school", body: `Ask about the experience at ${e.school_name}: what they like, and what they want to be different.`, tone: "sky" })
  if (e.admission_type === "hostel") s.push({ title: "Hostel", body: "Walk through accommodation, food, safety, study hours and how parents stay in touch.", tone: "emerald" })
  if (e.admission_type === "day")
    s.push({ title: "Day scholar", body: `Check commute${e.locality ? ` from ${e.locality}` : ""}, transport options and class timings.`, tone: "emerald" })
  if (e.source === "old_parent" || e.source === "employee" || e.source === "friends")
    s.push({ title: "Referral", body: `${e.source_detail ? `Referred by ${e.source_detail}. ` : ""}Ask how they know Modulus and what they've heard.`, tone: "violet" })
  if (e.source === "advertisement" || e.source === "social" || e.source === "hoarding")
    s.push({ title: "What caught their eye", body: `They saw ${opts.sourceLabel?.toLowerCase() ?? "our ad"}${e.source_detail ? ` (${e.source_detail})` : ""}. Ask what made them reach out.`, tone: "violet" })
  if (e.sibling_details) s.push({ title: "Sibling", body: `${e.sibling_details}. Build on the family's existing relationship.`, tone: "emerald" })
  if (e.primary_concern) s.push({ title: "Main concern", body: `${e.primary_concern}. Address this early.`, tone: "rose" })
  if (e.other_institutes) s.push({ title: "Comparing", body: `Also considering ${e.other_institutes}. Find out what matters most in their comparison.`, tone: "rose" })
  if (e.student_goal) s.push({ title: "Student's goal", body: `${e.student_goal}. Connect our programme to this goal.`, tone: "brand" })
  if ((opts.pendingConcerns ?? 0) > 0) s.push({ title: "Open concerns", body: `${opts.pendingConcerns} concern${opts.pendingConcerns === 1 ? " is" : "s are"} still pending from earlier conversations. Don't make them ask twice.`, tone: "rose" })
  return s
}
