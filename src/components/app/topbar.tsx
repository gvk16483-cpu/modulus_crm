import Link from "next/link"
import { Plus } from "lucide-react"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { Separator } from "@/components/ui/separator"
import { Button } from "@/components/ui/button"
import { GlobalSearch } from "./global-search"
import { NotificationsBell } from "./notifications-bell"
import type { CurrentStaff } from "@/lib/types"

export function Topbar({ me, unread }: { me: CurrentStaff; unread: number }) {
  const canCreate = me.permissions.includes("*") || me.permissions.includes("enquiry.create")
  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-background/80 px-3 backdrop-blur-xl sm:px-5 md:rounded-t-xl">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-5" />
      <GlobalSearch />
      <div className="ml-auto flex items-center gap-1.5">
        {canCreate && (
          <Button asChild size="sm" className="hidden h-8 sm:inline-flex">
            <Link href="/enquiries/new">
              <Plus /> New enquiry
            </Link>
          </Button>
        )}
        <NotificationsBell staffId={me.id} initialUnread={unread} />
      </div>
    </header>
  )
}
