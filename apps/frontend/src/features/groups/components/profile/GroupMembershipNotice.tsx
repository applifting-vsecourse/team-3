import { Info } from "lucide-react"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { personLabel } from "@/lib/person"

import type { GroupDetail } from "@/features/groups/api/groupSchemas"
import { useLeaveGroup } from "@/features/groups/hooks/useGroupMutations"
import { membershipHint, type MembershipState } from "@/features/groups/lib/membershipState"
import { showGroupError } from "@/features/groups/lib/showGroupError"

import { InactiveGroupNotice } from "./InactiveGroupNotice"
import { WithdrawRequestButton } from "./WithdrawRequestButton"

/**
 * What the viewer should know before acting: the group is over, recruits nobody, their request
 * waits, or an admin's invite lets them in at once. Nothing in any other state.
 */
export function GroupMembershipNotice({
  group,
  state,
}: {
  group: GroupDetail
  state: MembershipState
}) {
  const leave = useLeaveGroup(group.id)
  if (state === "inactive") return <InactiveGroupNotice />
  if (state === "paused") {
    return (
      <Alert variant="neutral">
        <Info aria-hidden />
        <AlertTitle>Skupina teď nenabírá nové členy</AlertTitle>
      </Alert>
    )
  }
  if (state === "invited") {
    return (
      <Alert variant="info">
        <Info aria-hidden />
        <AlertTitle>{membershipHint(state, group.type)}</AlertTitle>
      </Alert>
    )
  }
  if (state !== "pending") return null
  return (
    <div className="flex flex-col gap-2">
      {/* appears in place of the closed dialog's button, with no toast: read out (QA-A174) */}
      <Alert
        variant="info"
        role="status"
      >
        <Info aria-hidden />
        <AlertTitle>Žádost čeká na schválení</AlertTitle>
        <AlertDescription>{approverSentence(group.admins)}</AlertDescription>
      </Alert>
      {/* a mistaken or reconsidered request is withdrawn before an admin decides */}
      <WithdrawRequestButton
        isRecruitingPaused={group.recruitingPaused === true}
        isPending={leave.isPending}
        // the promise, not `mutate`'s callbacks: those are dropped once the refetched group takes
        // this notice off the page
        onConfirm={() =>
          void leave.mutateAsync().then(() => toast.success("Žádost je stažená"), showGroupError)
        }
      />
    </div>
  )
}

/** Without „Správce“ before the name („Správce Lucie Svobodová“): the app doesn't know anyone's gender. */
function approverSentence(admins: GroupDetail["admins"]): string {
  const [only] = admins
  return admins.length === 1 && only
    ? `Schválí nebo zamítne ji ${personLabel(only)}.`
    : "Schválí nebo zamítne ji správa skupiny."
}
