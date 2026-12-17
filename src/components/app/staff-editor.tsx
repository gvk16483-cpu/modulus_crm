"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Plus, Settings2, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Spinner } from "@/components/ui/spinner"
import { createStaff, setStaffActive, updateStaffRoles } from "@/lib/actions/admissions"
import type { RoleCode } from "@/lib/types"

type RoleOpt = { code: RoleCode; name: string; is_global: boolean }
type CampusOpt = { id: string; code: string; name: string; is_active: boolean }
type Assignment = { role_code: string; campus_id: string | null }

function RolesEditor({ value, onChange, roles, campuses, defaultCampus }: { value: Assignment[]; onChange: (v: Assignment[]) => void; roles: RoleOpt[]; campuses: CampusOpt[]; defaultCampus: string | null }) {
  const isGlobal = (code: string) => roles.find((r) => r.code === code)?.is_global ?? false
  return (
    <div className="grid gap-2">
      {value.map((a, i) => (
        <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2">
          <NativeSelect
            value={a.role_code}
            onChange={(e) => {
              const code = e.target.value
              onChange(value.map((x, j) => (j === i ? { role_code: code, campus_id: isGlobal(code) ? null : (x.campus_id ?? defaultCampus) } : x)))
            }}
          >
            {roles.map((r) => (
              <NativeSelectOption key={r.code} value={r.code}>{r.name}</NativeSelectOption>
            ))}
          </NativeSelect>
          <NativeSelect value={a.campus_id ?? ""} onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, campus_id: e.target.value || null } : x)))}>
            <NativeSelectOption value="">All campuses</NativeSelectOption>
            {campuses.map((c) => (
              <NativeSelectOption key={c.id} value={c.id}>
                {c.code} · {c.name}
                {c.is_active ? "" : " (not live)"}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <Button variant="ghost" size="icon" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Remove role">
            <X />
          </Button>
        </div>
      ))}
      <Button variant="outline" size="sm" className="w-fit" onClick={() => onChange([...value, { role_code: "counselor", campus_id: defaultCampus }])}>
        <Plus /> Add role
      </Button>
    </div>
  )
}

export function AddStaffButton({ roles, campuses, defaultCampus }: { roles: RoleOpt[]; campuses: CampusOpt[]; defaultCampus: string | null }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [pending, start] = useTransition()
  const [f, setF] = useState({ full_name: "", email: "", phone: "", designation: "", password: "" })
  const [assign, setAssign] = useState<Assignment[]>([{ role_code: "counselor", campus_id: defaultCampus }])
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((s) => ({ ...s, [k]: e.target.value }))
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus /> Add staff
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add staff</DialogTitle>
            <DialogDescription>Creates their login. Share the temporary password privately; they can change it from the sign-in page.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5"><Label>Full name</Label><Input value={f.full_name} onChange={set("full_name")} /></div>
              <div className="grid gap-1.5"><Label>Designation</Label><Input value={f.designation} onChange={set("designation")} placeholder="e.g. Senior Counselor" /></div>
              <div className="grid gap-1.5"><Label>Work email</Label><Input type="email" value={f.email} onChange={set("email")} /></div>
              <div className="grid gap-1.5"><Label>Phone</Label><Input value={f.phone} onChange={set("phone")} inputMode="tel" /></div>
            </div>
            <div className="grid gap-1.5"><Label>Temporary password</Label><Input type="text" value={f.password} onChange={set("password")} placeholder="At least 8 characters" autoComplete="off" /></div>
            <div className="grid gap-1.5">
              <Label>Roles</Label>
              <RolesEditor value={assign} onChange={setAssign} roles={roles} campuses={campuses} defaultCampus={defaultCampus} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await createStaff({ ...f, roles: assign })
                  if (!r.ok) return void toast.error(r.error)
                  toast.success(`${f.full_name} can now sign in`)
                  setOpen(false)
                  setF({ full_name: "", email: "", phone: "", designation: "", password: "" })
                  router.refresh()
                })
              }
            >
              {pending && <Spinner />} Create login
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

export function StaffEditor({ staff, roles, campuses }: { staff: { id: string; full_name: string; is_active: boolean; roles: Assignment[] }; roles: RoleOpt[]; campuses: CampusOpt[] }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [pending, start] = useTransition()
  const [assign, setAssign] = useState<Assignment[]>(staff.roles)
  const [active, setActive] = useState(staff.is_active)
  return (
    <>
      <Button variant="ghost" size="icon" onClick={() => { setAssign(staff.roles); setActive(staff.is_active); setOpen(true) }} aria-label={`Edit ${staff.full_name}`}>
        <Settings2 />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{staff.full_name}</DialogTitle>
            <DialogDescription>One person can hold several roles. They see one combined dashboard.</DialogDescription>
          </DialogHeader>
          <RolesEditor value={assign} onChange={setAssign} roles={roles} campuses={campuses} defaultCampus={campuses[0]?.id ?? null} />
          <label className="flex items-center justify-between rounded-xl border p-3">
            <span className="grid gap-0.5">
              <span className="text-sm font-medium">Active</span>
              <span className="text-xs text-muted-foreground">Inactive staff can&apos;t sign in. Their pending work must be reassigned.</span>
            </span>
            <Switch checked={active} onCheckedChange={setActive} />
          </label>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await updateStaffRoles(staff.id, assign)
                  if (!r.ok) return void toast.error(r.error)
                  if (active !== staff.is_active) {
                    const r2 = await setStaffActive(staff.id, active)
                    if (!r2.ok) return void toast.error(r2.error)
                  }
                  toast.success("Saved")
                  setOpen(false)
                  router.refresh()
                })
              }
            >
              {pending && <Spinner />} Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
