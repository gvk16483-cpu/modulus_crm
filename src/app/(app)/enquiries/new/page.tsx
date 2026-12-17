import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { requireStaff, getReference, getCampusStaff, can } from "@/lib/session"
import { EnquiryForm } from "@/components/app/enquiry-form"

export const metadata: Metadata = { title: "New enquiry" }

export default async function NewEnquiryPage() {
  const me = await requireStaff()
  if (!can(me, "enquiry.create")) redirect("/enquiries")
  const ref = await getReference()
  const campusId = me.primaryCampusId
  const staff = campusId ? await getCampusStaff(campusId) : []
  return (
    <div className="mx-auto max-w-4xl">
      <EnquiryForm
        mode="create"
        campusId={campusId}
        campuses={ref.campuses.filter((c) => me.campusIds.includes(c.id))}
        lists={ref.lists}
        courses={ref.courses}
        counselors={staff.filter((s) => s.roles.includes("counselor"))}
        telecallers={staff.filter((s) => s.roles.includes("telecaller"))}
      />
    </div>
  )
}
