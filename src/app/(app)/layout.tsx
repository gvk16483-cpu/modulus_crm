import { cookies } from "next/headers"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { AppSidebar } from "@/components/app/app-sidebar"
import { Topbar } from "@/components/app/topbar"
import { ReminderWatcher } from "@/components/app/reminder-watcher"
import { requireStaff, getSupabase, can, hasRole } from "@/lib/session"
import { todayIST } from "@/lib/format"
import { MagneticField } from "@/components/effects/magnetic-field"

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireStaff()
  const supabase = await getSupabase()
  const today = todayIST()
  const [{ count: due }, { count: unread }, { count: flags }] = await Promise.all([
    supabase.from("tasks").select("id", { count: "exact", head: true }).eq("assigned_to", me.id).eq("status", "pending").lte("due_date", today),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("recipient_id", me.id).is("read_at", null),
    can(me, "escalation.manage")
      ? supabase.from("escalations").select("id", { count: "exact", head: true }).eq("status", "open").in("level", hasRole(me, "director", "super_admin") ? ["center_head", "director"] : ["center_head"])
      : Promise.resolve({ count: 0 }),
  ])
  const cookieStore = await cookies()
  const open = cookieStore.get("sidebar_state")?.value !== "false"

  return (
    <SidebarProvider
      defaultOpen={open}
      style={{ "--sidebar-width": "calc(var(--spacing) * 64)", "--header-height": "calc(var(--spacing) * 14)" } as React.CSSProperties}
    >
      <AppSidebar me={me} counts={{ due: due ?? 0, flags: flags ?? 0 }} />
      <SidebarInset className="min-w-0">
        {/* dots only appear around the cursor, in the gaps between cards */}
        <MagneticField className="fixed inset-0 text-foreground" baseAlpha={0} radius={150} strength={0.3} gap={24} />
        <Topbar me={me} unread={unread ?? 0} />
        <div className="@container/main relative z-[1] flex-1 px-4 pt-4 pb-24 animate-in fade-in duration-300 sm:px-6 lg:px-8 lg:pt-6">{children}</div>
      </SidebarInset>
      <ReminderWatcher staffId={me.id} />
    </SidebarProvider>
  )
}
