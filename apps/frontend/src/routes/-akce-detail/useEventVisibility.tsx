import type { ReactNode } from "react"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import type { EventDetailSearch } from "@/features/premium/lib/premiumSearch"

import { EventVisibility } from "./EventVisibility"
import { usePromotionPlace } from "./usePromotionPlace"

type EventVisibilitySlots = {
  hasPromotionOffer: boolean
  /** The dark card with „Promovat akci“, the detail's one prominent button. */
  promotionOffer: ReactNode
  /** The quiet „Zviditelnit akci“ among the organizer's other actions. */
  quietVisibility: ReactNode
}

/** Topping and promoting on the detail, in one of its two places and never in both. */
export function useEventVisibility(
  event: EventDetail | undefined,
  viewerId: string | null | undefined,
  search: EventDetailSearch,
): EventVisibilitySlots {
  const hasPromotionOffer = usePromotionPlace(event, viewerId, search)
  const visibility = event ? (
    <EventVisibility
      event={event}
      viewerId={viewerId}
      search={search}
    />
  ) : null
  return {
    hasPromotionOffer,
    promotionOffer: hasPromotionOffer ? visibility : null,
    quietVisibility: hasPromotionOffer ? null : visibility,
  }
}
