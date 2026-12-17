"use client"

import { useActionState } from "react"
import { CheckCircle2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Spinner } from "@/components/ui/spinner"
import { submitWebEnquiry, type WebEnquiryState } from "./actions"

export function WebEnquiryForm({ campuses, courses, defaultCentre, source }: { campuses: { code: string; name: string }[]; courses: { id: string; name: string }[]; defaultCentre?: string; source?: string }) {
  const [state, action, pending] = useActionState<WebEnquiryState, FormData>(submitWebEnquiry, null)

  if (state?.ok)
    return (
      <Card>
        <CardContent className="grid place-items-center gap-3 py-10 text-center">
          <CheckCircle2 className="size-10 text-emerald-600" />
          <h2 className="text-xl font-semibold">Thank you!</h2>
          <p className="max-w-sm text-sm text-muted-foreground">
            We&apos;ve received your enquiry{state.campus ? ` for ${state.campus}` : ""}. Our team will call you soon.
          </p>
          {state.enquiryNo !== "—" && (
            <p className="text-sm">
              Your reference number is <span className="font-mono font-semibold">{state.enquiryNo}</span>
            </p>
          )}
        </CardContent>
      </Card>
    )

  return (
    <Card>
      <CardContent>
        <form action={action} className="grid gap-4">
          <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
          <input type="hidden" name="source" value={source ?? "website"} />
          {campuses.length > 1 ? (
            <div className="grid gap-1.5">
              <Label htmlFor="campus_code">Centre</Label>
              <NativeSelect id="campus_code" name="campus_code" defaultValue={defaultCentre ?? campuses[0]?.code} className="w-full">
                {campuses.map((c) => (
                  <NativeSelectOption key={c.code} value={c.code}>{c.name}</NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
          ) : (
            <input type="hidden" name="campus_code" value={campuses[0]?.code ?? "MKP"} />
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="student_name">Student&apos;s name *</Label>
              <Input id="student_name" name="student_name" required autoComplete="off" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="parent_name">Parent&apos;s name</Label>
              <Input id="parent_name" name="parent_name" autoComplete="name" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="mobile1">Mobile number *</Label>
              <Input id="mobile1" name="mobile1" required inputMode="tel" autoComplete="tel" placeholder="10-digit number" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" autoComplete="email" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="present_class">Class now studying</Label>
              <NativeSelect id="present_class" name="present_class" defaultValue="" className="w-full">
                <NativeSelectOption value="">Select</NativeSelectOption>
                {[5, 6, 7, 8, 9, 10, 11, 12].map((n) => (
                  <NativeSelectOption key={n} value={String(n)}>Class {n}</NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="course_id">Interested in</Label>
              <NativeSelect id="course_id" name="course_id" defaultValue="" className="w-full">
                <NativeSelectOption value="">Not sure yet</NativeSelectOption>
                {courses.map((c) => (
                  <NativeSelectOption key={c.id} value={c.id}>{c.name}</NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="admission_type">Hostel or day scholar</Label>
              <NativeSelect id="admission_type" name="admission_type" defaultValue="" className="w-full">
                <NativeSelectOption value="">Not sure yet</NativeSelectOption>
                <NativeSelectOption value="day">Day scholar</NativeSelectOption>
                <NativeSelectOption value="hostel">Hostel</NativeSelectOption>
              </NativeSelect>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="locality">Area / locality</Label>
              <Input id="locality" name="locality" />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="message">Anything you&apos;d like us to know?</Label>
            <Textarea id="message" name="message" rows={3} className="resize-none" />
          </div>
          {state && !state.ok && <p className="text-sm text-rose-600">{state.error}</p>}
          <Button type="submit" className="h-11" disabled={pending}>
            {pending && <Spinner />} Send enquiry
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
