import { useState } from "react"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import type { EventDetailSearch } from "@/features/premium/lib/premiumSearch"
import { isPromotionOffered } from "@/features/premium/lib/promotionOffer"

/**
 * Whether the detail shows the offer to promote. The dialog lives where its button is, in the
 * offer's place or among the quiet actions, and the detail refreshes by itself: while the dialog
 * is open the answer holds, so someone joining meanwhile doesn't throw away a half-filled payment.
 */
export function usePromotionPlace(
  event: EventDetail | undefined,
  viewerId: string | null | undefined,
  { topovat, propagovat }: EventDetailSearch,
): boolean {
  const isDialogOpen = topovat === 1 || propagovat === 1
  const isOffered = event && viewerId ? isPromotionOffered(event, viewerId) : undefined
  const [didOffer, setDidOffer] = useState(isOffered)
  const isHeld = isDialogOpen && didOffer !== undefined
  if (!isHeld && didOffer !== isOffered) setDidOffer(isOffered)
  return (isHeld ? didOffer : isOffered) ?? false
}
