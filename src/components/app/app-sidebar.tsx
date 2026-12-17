"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { BellRing, CalendarCheck2, Flag, LayoutDashboard, ListChecks, LogOut, Moon, PhoneCall, Plus, Sun, Users, UsersRound } from "lucide-react"
import { useTheme } from "next-themes"
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader,
  SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, SidebarRail, useSidebar,
} from "@/components/ui/sidebar"
import { BrandLockup } from "@/components/brand/logo"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { signOut } from "@/lib/actions/auth"
import { initials, ROLE_LABEL } from "@/lib/format"
import type { CurrentStaff } from "@/lib/types"

type Item = { href: string; label: string; icon: React.ElementType; badge?: number; tone?: "brand" | "danger" }

export function AppSidebar({ me, counts }: { me: CurrentStaff; counts: { due: number; flags: number } }) {
  const pathname = usePathname()
  const { setOpenMobile } = useSidebar()
  const { resolvedTheme, setTheme } = useTheme()
  const can = (p: string) => me.permissions.includes("*") || me.permissions.includes(p)
  const has = (...r: string[]) => r.some((x) => me.roleCodes.includes(x as never))

  const work: Item[] = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/tasks", label: "My work", icon: ListChecks, badge: counts.due, tone: "brand" },
  ]
  const admissions: Item[] = [
    ...(can("enquiry.create") ? [{ href: "/enquiries/new", label: "New enquiry", icon: Plus }] : []),
    { href: "/enquiries", label: "All enquiries", icon: UsersRound },
    ...(has("telecaller") ? [{ href: "/tasks?type=follow_up", label: "Call queue", icon: PhoneCall }] : []),
    ...(has("front_office", "center_head") ? [{ href: "/enquiries?view=visits", label: "Expected visits", icon: CalendarCheck2 }] : []),
    ...(can("escalation.manage") ? [{ href: "/flags", label: "Flags", icon: Flag, badge: counts.flags, tone: "danger" as const }] : []),
  ]
  const org: Item[] = [{ href: "/team", label: has("super_admin") ? "Staff & roles" : "Team", icon: Users }]

  const isActive = (href: string) => {
    const [path, q] = href.split("?")
    if (q) return false
    return path === "/dashboard" ? pathname === path : pathname === path || (pathname.startsWith(path + "/") && path !== "/enquiries") || (path === "/enquiries" && pathname.startsWith("/enquiries/") && pathname !== "/enquiries/new")
  }

  const render = (items: Item[]) =>
    items.map((it) => (
      <SidebarMenuItem key={it.href}>
        <SidebarMenuButton asChild isActive={isActive(it.href)} tooltip={it.label}>
          <Link href={it.href} onClick={() => setOpenMobile(false)}>
            <it.icon />
            <span>{it.label}</span>
          </Link>
        </SidebarMenuButton>
        {!!it.badge && (
          <SidebarMenuBadge className={it.tone === "danger" ? "bg-rose-500/12 text-rose-600 dark:text-rose-400" : "bg-brand/15 text-amber-800 dark:text-brand"}>
            {it.badge}
          </SidebarMenuBadge>
        )}
      </SidebarMenuItem>
    ))

  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader className="px-3 pt-4 pb-2 group-data-[collapsible=icon]:px-1.5">
        <Link href="/dashboard" className="group-data-[collapsible=icon]:[&_.grid:last-child]:hidden">
          <BrandLockup />
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>{render(work)}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Admissions</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>{render(admissions)}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Organisation</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>{render(org)}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup className="mt-auto group-data-[collapsible=icon]:hidden">
          <div className="rounded-xl border border-dashed p-3 text-xs leading-relaxed text-muted-foreground">
            <BellRing className="mb-1.5 size-4 text-brand" />
            Reminders pop up here at the time you scheduled, while the CRM is open.
          </div>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent">
              <Avatar className="size-8 rounded-lg">
                <AvatarFallback className="rounded-lg bg-zinc-900 text-[11px] font-semibold text-brand">{initials(me.full_name)}</AvatarFallback>
              </Avatar>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">{me.full_name}</span>
                <span className="truncate text-xs text-muted-foreground">{me.roleCodes.map((r) => ROLE_LABEL[r]).join(" + ")}</span>
              </div>
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-60">
            <DropdownMenuLabel className="font-normal">
              <div className="text-sm font-medium">{me.full_name}</div>
              <div className="truncate text-xs text-muted-foreground">{me.email}</div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
              {resolvedTheme === "dark" ? <Sun /> : <Moon />} {resolvedTheme === "dark" ? "Light mode" : "Dark mode"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => signOut()}>
              <LogOut /> Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
