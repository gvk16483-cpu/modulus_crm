import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { requireStaff, getSupabase, getReference, can } from "@/lib/session"
import { EnquiryForm } from "@/components/app/enquiry-form"
import type { EnquiryRow } from "@/lib/types"

export const metadata: Metadata = { title: "Edit enquiry" }

export default async function EditEnquiryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const me = await requireStaff()
  const supabase = await getSupabase()
  const { data: e } = await supabase.from("enquiries").select("*").eq("id", id).maybeSingle<EnquiryRow>()
  if (!e) notFound()
  const allowed = can(me, "enquiry.edit_any") || (can(me, "enquiry.edit_own") && e.counselor_id === me.id)
  if (!allowed) redirect(`/enquiries/${id}`)
  const ref = await getReference()
  return (
    <div className="mx-auto max-w-4xl">
      <EnquiryForm mode="edit" campusId={e.campus_id} campuses={ref.campuses} lists={ref.lists} courses={ref.courses} initial={e} />
    </div>
  )
}
