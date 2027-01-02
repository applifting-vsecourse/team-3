import {
  canMakeVisible,
  isPromotionOffered,
  type PlaceableEvent,
} from "@/features/premium/lib/promotionOffer"

import { TopEventDialog } from "./TopEventDialog"
import { type VisibilityTab } from "./VisibilityTabs"

type EventToppingProps = {
  /** The detail's event (features/events `EventDetail`), as much of it as the rules need. */
  event: PlaceableEvent & { id: string; activity: { name: string } }
  viewerId: string | null | undefined
  hasPromotionOffer?: boolean
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  /** After a topping or a promotion: the page refreshes the event and the lists (features/events). */
  onTopped?: () => void
  /** `?propagovat=1`: the dialog opens on its promotion tab (#104). */
  initialTab?: VisibilityTab
  /** For tests. */
  now?: Date
  /** For tests; the app reads VITE_PREMIUM_ENABLED. */
  isEnabled?: boolean
}

/**
 * Topping (#69) and promotion (#104) on the event's detail, in one dialog, for who may buy them
 * (`canMakeVisible`). Anyone else — also following `?topovat=1` — sees nothing.
 */
export function EventTopping({
  event,
  viewerId,
  hasPromotionOffer,
  isOpen,
  onOpenChange,
  onTopped,
  initialTab,
  now,
  isEnabled,
}: EventToppingProps) {
  if (!canMakeVisible(event, viewerId, { now, isEnabled })) return null
  return (
    <TopEventDialog
      eventId={event.id}
      viewerId={viewerId}
      activityName={event.activity.name}
      hasPromotionOffer={
        hasPromotionOffer ?? isPromotionOffered(event, viewerId, { now, isEnabled })
      }
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      onTopped={onTopped}
      missingToMin={event.missingToMin ?? 0}
      initialTab={initialTab}
    />
  )
}
