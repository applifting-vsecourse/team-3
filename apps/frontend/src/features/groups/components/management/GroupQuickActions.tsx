import { Link } from "@tanstack/react-router"
import { Plus } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

import type { GroupDetail } from "@/features/groups/api/groupSchemas"

import { GroupInviteMenu } from "./GroupInviteMenu"
import { QUICK_ACTION_CLASS, QuickActionContent } from "./QuickAction"
import { SendAnnouncementButton } from "./SendAnnouncementButton"

/** What an admin comes to do most days: invite, write to the members, found an event. */
export function GroupQuickActions({
  group,
  viewerId,
  memberCount,
  className,
}: {
  group: GroupDetail
  viewerId: string
  memberCount: number
  className?: string
}) {
  return (
    <section
      aria-label="Skupina a její akce"
      className={cn(
        "flex gap-2 md:flex-col md:rounded-2xl md:border md:border-card-border md:bg-card md:p-4 md:text-card-foreground",
        className,
      )}
    >
      <GroupInviteMenu group={group} />
      {/* alone there is nobody to write to */}
      {memberCount > 1 ? (
        <SendAnnouncementButton
          groupId={group.id}
          viewerId={viewerId}
          memberCount={memberCount}
        />
      ) : null}
      <Button
        asChild
        variant="ghost"
        className={QUICK_ACTION_CLASS}
      >
        <Link
          to="/skupiny/$groupId/akce/nova"
          params={{ groupId: group.id }}
          aria-label="Založit akci skupiny"
        >
          <QuickActionContent
            icon={Plus}
            shortLabel="Založit akci"
            label="Založit akci skupiny"
            description="Pro všechny, nebo jen pro členy"
          />
        </Link>
      </Button>
    </section>
  )
}
