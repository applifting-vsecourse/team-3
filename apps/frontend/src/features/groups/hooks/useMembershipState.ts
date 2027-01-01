import { useQuery } from "@tanstack/react-query"

import { groupInviteLookupQueryOptions } from "@/features/groups/api/groupInviteQueryOptions"
import type { GroupDetail } from "@/features/groups/api/groupSchemas"
import { membershipState, type MembershipState } from "@/features/groups/lib/membershipState"

/** `membershipState` with the invite's code checked: one that leads nowhere (used up, expired) doesn't count. */
export function useMembershipState(
  group: GroupDetail,
  { isSignedIn, inviteCode }: { isSignedIn: boolean; inviteCode?: string },
): MembershipState {
  // cached from the invite's page
  const invite = useQuery({
    ...groupInviteLookupQueryOptions(inviteCode ?? ""),
    enabled: Boolean(inviteCode),
  })
  return membershipState(group, {
    isSignedIn,
    hasUsableInvite: Boolean(inviteCode) && invite.data?.isUsable !== false,
  })
}
