"use server"

import { createAdminClient } from "@/lib/supabase/admin"

export type WebEnquiryState = { ok: true; enquiryNo: string; campus: string } | { ok: false; error: string } | null

export async function submitWebEnquiry(_: WebEnquiryState, fd: FormData): Promise<WebEnquiryState> {
  // Honeypot: real people never fill this hidden field.
  if (String(fd.get("website") ?? "").trim()) return { ok: true, enquiryNo: "—", campus: "" }
  const get = (k: string) => {
    const v = String(fd.get(k) ?? "").trim()
    return v || null
  }
  const student = get("student_name")
  const mobile = (get("mobile1") ?? "").replace(/\D/g, "").slice(-10)
  if (!student || student.length < 2) return { ok: false, error: "Please enter the student's name." }
  if (!/^[6-9]\d{9}$/.test(mobile)) return { ok: false, error: "Please enter a valid 10-digit mobile number." }

  const admin = createAdminClient()
  const { data, error } = await admin.rpc("create_web_enquiry", {
    p: {
      campus_code: get("campus_code") ?? "MKP",
      student_name: student,
      parent_name: get("parent_name"),
      mobile1: mobile,
      email: get("email"),
      present_class: get("present_class"),
      course_id: get("course_id"),
      admission_type: get("admission_type"),
      locality: get("locality"),
      message: get("message"),
      source: get("source") ?? "website",
    },
  })
  if (error) return { ok: false, error: "Something went wrong. Please call us or try again." }
  const row = (data as { enquiry_no: string; campus_name: string }[])[0]
  return { ok: true, enquiryNo: row.enquiry_no, campus: row.campus_name }
}
