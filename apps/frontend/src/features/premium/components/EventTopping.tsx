import { isPremiumEnabled } from "@/config/env"

import { TopEventDialog } from "./TopEventDialog"

type EventToppingProps = {
  /** The detail's event (features/events `EventDetail`), as much of it as the rules need. */
  event: {
    id: string
    organizer: { id: string }
    status: string
    visibility: string
    startsAt: Date
    isPromoted: boolean
  }
  viewerId: string | null | undefined
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  /** After a topping: the page refreshes the event and the lists (they belong to features/events). */
  onTopped?: () => void
  /** For tests. */
  now?: Date
  /** For tests; the app reads VITE_PREMIUM_ENABLED. */
  isEnabled?: boolean
}

/**
 * „Topovat akci“ on the event's detail (#69): only with the paid plan on, only for the event's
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
    />
  )
}
