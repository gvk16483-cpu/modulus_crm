"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Plus } from "lucide-react"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { Separator } from "@/components/ui/separator"
import { Button } from "@/components/ui/button"
import { GlobalSearch } from "./global-search"
import { NotificationsBell } from "./notifications-bell"
import { ThemeToggle } from "./theme-toggle"
import type { CurrentStaff } from "@/lib/types"

const TITLES: [RegExp, string][] = [
  [/^\/dashboard/, "Dashboard"],
  [/^\/tasks/, "My work"],
  [/^\/enquiries\/new/, "New enquiry"],
  [/^\/enquiries\/[^/]+\/edit/, "Edit enquiry"],
  [/^\/enquiries\/[^/]+/, "Student profile"],
  [/^\/enquiries/, "Enquiries"],
  [/^\/flags/, "Flags"],
  [/^\/team/, "Team"],
]

export function Topbar({ me, unread }: { me: CurrentStaff; unread: number }) {
  const pathname = usePathname()
  const title = TITLES.find(([r]) => r.test(pathname))?.[1] ?? ""
  const canCreate = me.permissions.includes("*") || me.permissions.includes("enquiry.create")
  return (
    <header className="sticky top-0 z-30 flex h-(--header-height) shrink-0 items-center gap-2 border-b bg-background/75 backdrop-blur-xl transition-[width,height] ease-linear md:rounded-t-xl">
      <div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="mx-2 data-[orientation=vertical]:h-4" />
        <h1 className="hidden text-base font-medium md:block">{title}</h1>
        <div className="ml-auto flex items-center gap-1.5">
          <GlobalSearch />
          {canCreate && (
            <Button asChild size="sm" className="hidden h-8 sm:inline-flex">
              <Link href="/enquiries/new">
                <Plus /> New enquiry
              </Link>
            </Button>
          )}
          <ThemeToggle />
          <NotificationsBell staffId={me.id} initialUnread={unread} />
        </div>
      </div>
    </header>
  )
}
