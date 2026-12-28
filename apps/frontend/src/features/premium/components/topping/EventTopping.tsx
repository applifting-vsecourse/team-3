import { isPremiumEnabled } from "@/config/env"

import { TopEventDialog } from "./TopEventDialog"
import { type VisibilityTab } from "./VisibilityTabs"

type EventToppingProps = {
  /** The detail's event (features/events `EventDetail`), as much of it as the rules need. */
  event: {
    id: string
    organizer: { id: string }
    status: string
    visibility: string
    startsAt: Date
    isPromoted: boolean
    /** People missing to the minimum: the dialog opens on promoting then (#104, US-15). */
    missingToMin?: number
  }
  viewerId: string | null | undefined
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
 * „Zviditelnit akci“ on the event's detail: topping (#69) and promotion (#104) in one dialog: only with the paid plan on, only for the event's
 * organizer (not a group's other admins: the topping is paid from one person's plan), and only
 * while the event is published and ahead. Anyone else — also following `?topovat=1` — sees
 * nothing.
 */
export function EventTopping({
  event,
  viewerId,
  isOpen,
  onOpenChange,
  onTopped,
  initialTab,
  now = new Date(),
  isEnabled = isPremiumEnabled,
}: EventToppingProps) {
  const canTop =
    isEnabled &&
    viewerId != null &&
    event.organizer.id === viewerId &&
    event.status === "published" &&
    // only a public event shows in the lists a topping lifts (the API refuses the rest)
    event.visibility === "public" &&
    event.startsAt > now
  if (!canTop) return null
  return (
    <TopEventDialog
      eventId={event.id}
      viewerId={viewerId}
      isPromoted={event.isPromoted}
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      onTopped={onTopped}
      missingToMin={event.missingToMin ?? 0}
      initialTab={initialTab}
    />
  )
}
