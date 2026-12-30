import { useQuery } from "@tanstack/react-query"

import { isPremiumEnabled } from "@/config/env"

import { premiumStatusQueryOptions } from "@/features/premium/api/premiumQueryOptions"

type MembersOnlyLock = {
  isLocked: boolean
  /** Free ones left without Plus; null with Plus, with the paid plan off or not known. */
  starterLeft: number | null
  /** The plan couldn't be read: the form then mustn't start on what may use a free one up. */
  isUnknown: boolean
  isPending: boolean
}

/**
 * A group's new members-only event is free for the first few, then a Plus feature. `isLocked` only
 * once the plan is known to be Free with none left: if it fails, the API's 402 still holds the
 * line. `isPending` while a signed-in user's plan loads: the form takes its starting values once,
 * so it waits for the plan.
 */
export function useIsMembersOnlyLocked(
  viewerId: string | undefined,
  isEnabled: boolean = isPremiumEnabled,
): MembersOnlyLock {
  const isAsked = isEnabled && Boolean(viewerId)
  const status = useQuery({
    ...premiumStatusQueryOptions(viewerId ?? ""),
    enabled: isAsked,
  })
  const left = isEnabled && status.data?.plan === "free" ? status.data.starterMembersOnlyLeft : null
  return {
    isLocked: left === 0,
    starterLeft: left === 0 ? null : left,
    isUnknown: isAsked && status.isError && !status.data,
    isPending: isAsked && status.isPending,
  }
}
