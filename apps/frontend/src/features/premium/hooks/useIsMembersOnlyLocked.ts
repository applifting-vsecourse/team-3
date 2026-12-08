import { useQuery } from "@tanstack/react-query"

import { isPremiumEnabled } from "@/config/env"

import { premiumStatusQueryOptions } from "@/features/premium/api/premiumQueryOptions"

/**
 * A new members-only event of a group is a Plus feature (#354, sprint 5). `isLocked` only once the
 * plan is known to be Free: if it fails, the API's 402 still holds the line. `isPending` while a
 * signed-in user's plan loads: the form takes its starting values once, so it waits for the plan.
 */
export function useIsMembersOnlyLocked(
  viewerId: string | undefined,
  isEnabled: boolean = isPremiumEnabled,
): { isLocked: boolean; isPending: boolean } {
  const isAsked = isEnabled && Boolean(viewerId)
  const status = useQuery({
    ...premiumStatusQueryOptions(viewerId ?? ""),
    enabled: isAsked,
  })
  return {
    isLocked: isEnabled && status.data !== undefined && status.data.plan !== "plus",
    isPending: isAsked && status.isPending,
  }
}
