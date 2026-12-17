// Seeds a demo campus team and sample enquiries. Local / staging only.
// Usage: node --env-file=.env.local scripts/seed-demo.mjs
import { createClient } from "@supabase/supabase-js"

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const service = process.env.SUPABASE_SERVICE_ROLE_KEY
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const password = process.env.DEMO_PASSWORD || "Modulus@2027"
if (!url || !service || !anon) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY")

const admin = createClient(url, service, { auth: { persistSession: false } })

const team = [
  { email: "admin@modulus.demo", name: "Sanjay Rao", designation: "Super Admin", roles: ["super_admin"] },
  { email: "director@modulus.demo", name: "Dr. Kavitha Menon", designation: "Director", roles: ["director"] },
  { email: "ch@modulus.demo", name: "Ramesh Varma", designation: "Center Head", roles: ["center_head"] },
  { email: "ac1@modulus.demo", name: "Anjali Reddy", designation: "Admission Counselor", roles: ["counselor"] },
  { email: "ac2@modulus.demo", name: "Vikram Shetty", designation: "Admission Counselor", roles: ["counselor"] },
  { email: "fo@modulus.demo", name: "Priya Nair", designation: "Front Office", roles: ["front_office", "telecaller"] },
  { email: "tc1@modulus.demo", name: "Lakshmi Devi", designation: "Telecaller", roles: ["telecaller"] },
  { email: "edp@modulus.demo", name: "Kiran Kumar", designation: "EDP", roles: ["edp"] },
]

const { data: campus } = await admin.from("campuses").select("id").eq("code", "MKP").single()
const ids = {}
for (const m of team) {
  let { data: list } = await admin.auth.admin.listUsers({ perPage: 200 })
  let user = list.users.find((u) => u.email === m.email)
  if (!user) {
    const { data, error } = await admin.auth.admin.createUser({ email: m.email, password, email_confirm: true, user_metadata: { full_name: m.name } })
    if (error) throw error
    user = data.user
  }
  ids[m.email] = user.id
  await admin.from("staff").upsert({ id: user.id, full_name: m.name, email: m.email, designation: m.designation, phone: "98" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0") })
  for (const r of m.roles) {
    const global = r === "super_admin" || r === "director"
    await admin.from("staff_roles").upsert({ staff_id: user.id, role_code: r, campus_id: global ? null : campus.id }, { ignoreDuplicates: true })
  }
}
console.log("staff ready")

async function as(email) {
  const c = createClient(url, anon, { auth: { persistSession: false } })
  const { error } = await c.auth.signInWithPassword({ email, password })
  if (error) throw error
  return c
}
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data }

const fo = await as("fo@modulus.demo")
const ac1 = await as("ac1@modulus.demo")
const ac2 = await as("ac2@modulus.demo")
const tc = await as("tc1@modulus.demo")

const { count } = await admin.from("enquiries").select("*", { count: "exact", head: true })
if (count > 0) { console.log("enquiries already exist; skipping samples"); process.exit(0) }

const courses = Object.fromEntries(must(await admin.from("courses").select("id, code")).map((c) => [c.code, c.id]))
const today = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }))
const day = (n) => { const d = new Date(today); d.setDate(d.getDate() + n); if (d.getDay() === 0) d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10) }

const samples = [
  { student_name: "Aditya Reddy", parent_name: "Ramesh Reddy", parent_relation: "father", mobile1: "9848012345", present_class: 10, admission_class: 11, board: "cbse", course: "JEE", admission_type: "day", school_name: "Delhi Public School, Miyapur", source: "old_parent", source_detail: "Sai Krishna's father", locality: "KPHB Colony", sibling_details: "Elder brother studied at Modulus (2023 batch)", counselor: "ac1" },
  { student_name: "Ananya Sharma", parent_name: "Suresh Sharma", parent_relation: "father", mobile1: "9701234567", mobile2: "9701234500", present_class: 8, admission_class: 9, board: "icse", course: "FOUNDATION", admission_type: "day", school_name: "Johnson Grammar School", source: "advertisement", source_detail: "Eenadu newspaper", locality: "Kukatpally", counselor: "ac1" },
  { student_name: "Sai Krishna", parent_name: "Ravi Kumar", parent_relation: "father", mobile1: "9866011223", present_class: 10, admission_class: 11, board: "ssc", course: "JEE", admission_type: "hostel", school_name: "Sri Chaitanya School", source: "friends", locality: "Nizampet", counselor: "ac2" },
  { student_name: "Harsha Varma", parent_name: "Lalitha Varma", parent_relation: "mother", mobile1: "9959988776", present_class: 10, admission_class: 11, board: "cbse", course: "NEET", admission_type: "day", school_name: "Oakridge International", source: "google", locality: "Miyapur", counselor: "ac2" },
  { student_name: "Meghana Rao", parent_name: "Srinivas Rao", parent_relation: "father", mobile1: "9000112233", present_class: 7, admission_class: 8, board: "cbse", course: "FOUNDATION", admission_type: "day", school_name: "Meridian School", source: "employee", locality: "Kukatpally", counselor: "ac1" },
  { student_name: "Pranav Kumar", parent_name: "Deepa Kumar", parent_relation: "mother", mobile1: "9177001122", present_class: 10, admission_class: 11, board: "ssc", course: "JEE", source: "website", channel: "website", locality: "Bachupally" },
  { student_name: "Rohit Goud", parent_name: "Mahesh Goud", mobile1: "9391122334", course: "NEET", channel: "phone", source: "social" },
]

for (const s of samples) {
  const { course, counselor, ...rest } = s
  const e = must(await fo.rpc("create_enquiry", { p: { ...rest, course_id: courses[course], campus_id: campus.id, counselor_id: counselor ? ids[`${counselor}@modulus.demo`] : null } }))
  s.id = e.id
}
console.log("enquiries created")

const [aditya, ananya, sai, harsha, meghana] = samples
await must(await fo.rpc("record_visit", { p_enquiry: aditya.id, p_notes: "Father and student visited. Keen on JEE integrated.", p_visitors: "Father, student" }))
await must(await ac1.rpc("log_counseling", { p: { enquiry_id: aditya.id, mode: "in_person", discussion: "Explained JEE integrated programme, faculty and batch structure. Student is strong in maths. Father wants to understand scholarships.", explained: "MSET and scholarship process, batch allocation", interest_level: "interested", new_concerns: [{ category: "fees", description: "Wants clarity on the annual fee and instalments" }, { category: "batch", description: "Asked how batches are allocated" }], next_followup_date: day(0), next_action: "Discuss MSET registration", next_purpose: "mset_registration" } }))
await must(await ac1.rpc("set_followup_owner", { p_enquiry: aditya.id, p_telecaller: ids["tc1@modulus.demo"], p_reason: "Lakshmi will handle MSET reminders" }))

await must(await ac1.rpc("log_follow_up", { p: { enquiry_id: ananya.id, outcome: "reached", interest_level: "undecided", remarks: "Mother wants to discuss with family. Comparing with another institute near home.", next_followup_date: day(-0), next_purpose: "decision_followup", next_action: "Call after family discussion" } }))

for (const r of ["not_answered", "switched_off"]) {
  await must(await ac2.rpc("log_follow_up", { p: { enquiry_id: sai.id, outcome: "no_response", no_response_reason: r, remarks: "Tried calling, no answer.", next_followup_date: day(1), next_purpose: "first_contact" } }))
}
await must(await ac2.rpc("log_follow_up", { p: { enquiry_id: harsha.id, outcome: "reached", interest_level: "interested", remarks: "Mother very positive about NEET programme, wants a campus visit on Saturday.", next_followup_date: day(2), next_purpose: "visit_reminder" } }))
await must(await ac1.rpc("log_follow_up", { p: { enquiry_id: meghana.id, outcome: "reached", interest_level: "not_interested", remarks: "Father says the timings clash with school. Not interested for now.", next_followup_date: day(3), next_purpose: "reason_review" } }))

// Make a couple of tasks overdue so the dashboard shows the overdue state
await admin.from("tasks").update({ due_date: day(-2) }).eq("enquiry_id", ananya.id).eq("status", "pending")
await admin.from("tasks").update({ due_date: day(-1) }).eq("enquiry_id", meghana.id).eq("status", "pending")
console.log("demo data ready. Password for all demo users:", password)
