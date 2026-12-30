import { Link } from "@tanstack/react-router"
import { Plus } from "lucide-react"

import { Button } from "@/components/ui/button"

import type { GroupDetail } from "@/features/groups/api/groupSchemas"
import { useLeaveGroup } from "@/features/groups/hooks/useGroupMutations"
import type { MembershipState } from "@/features/groups/lib/membershipState"
import { showGroupError } from "@/features/groups/lib/showGroupError"

import { LeaveGroupButton } from "./LeaveGroupButton"

/** What else someone in the group can do on its page: an admin founds its event, a member leaves. */
export function GroupSecondaryAction({
  group,
  state,
}: {
  group: GroupDetail
  state: MembershipState
}) {
  const leave = useLeaveGroup(group.id)
  if (state === "admin") {
    return (
      <Button
        asChild
        variant="outline"
        size="lg"
        className="h-11"
      >
        <Link
          to="/skupiny/$groupId/akce/nova"
          params={{ groupId: group.id }}
        >
          <Plus aria-hidden />
          Založit akci skupiny
        </Link>
      </Button>
    )
  }
  if (state !== "member") return null
  return (
    <LeaveGroupButton
      isRecruitingPaused={group.recruitingPaused === true}
      isPending={leave.isPending}
      // the promise, not `mutate`'s callback: whoever was removed meanwhile loses this button too
      onConfirm={() => void leave.mutateAsync().catch(showGroupError)}
    />
  )
}
