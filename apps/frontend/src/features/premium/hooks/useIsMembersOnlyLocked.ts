import { useQuery } from "@tanstack/react-query"

import { isPremiumEnabled } from "@/config/env"

import { premiumStatusQueryOptions } from "@/features/premium/api/premiumQueryOptions"

/**
 * A new members-only event of a group is a Plus feature (#354, sprint 5). Locked only once the
 * plan is known to be Free: while it loads, or if it fails, the API's 402 still holds the line.
 */
export function useIsMembersOnlyLocked(
  viewerId: string | undefined,
  isEnabled: boolean = isPremiumEnabled,
): boolean {
  const status = useQuery({
    ...premiumStatusQueryOptions(viewerId ?? ""),
    enabled: isEnabled && Boolean(viewerId),
  })
  return isEnabled && status.data !== undefined && status.data.plan !== "plus"
}
