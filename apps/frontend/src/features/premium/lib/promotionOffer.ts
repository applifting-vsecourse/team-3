import { isPremiumEnabled } from "@/config/env"

/** An event (features/events), as much of it as the rules need. */
export type PlaceableEvent = {
  organizer: { id: string }
  status: string
  visibility: string
  startsAt: Date
  /** People missing to the minimum. */
  missingToMin?: number
  /** Requests the organizer can approve before paying to reach more people. */
  pendingRequests?: number | null
  /** Until when it is promoted; the API sends it only to its organizer. */
  recommendedUntil?: Date | null
}

type Options = {
  /** For tests. */
  now?: Date
  /** For tests; the app reads VITE_PREMIUM_ENABLED. */
  isEnabled?: boolean
}

/**
 * Whether the viewer may top or promote the event: only with the paid plan on, only its organizer
 * (not a group's other admins: it is paid from one person's plan), and only a public event,
 * published and ahead — the API refuses the rest.
 */
export const canMakeVisible = (
  event: PlaceableEvent,
  viewerId: string | null | undefined,
  { now = new Date(), isEnabled = isPremiumEnabled }: Options = {},
): viewerId is string =>
  isEnabled &&
  viewerId != null &&
  event.organizer.id === viewerId &&
  event.status === "published" &&
  event.visibility === "public" &&
  event.startsAt > now

/**
 * Whether the detail offers „Promovat akci“ as its one prominent button: even approving all the
 * requests would leave people missing, and no promotion runs. A topping doesn't stand in the way, it brings nobody the event fits.
 */
export const isPromotionOffered = (
  event: PlaceableEvent,
  viewerId: string | null | undefined,
  options?: Options,
): boolean =>
  canMakeVisible(event, viewerId, options) &&
  (event.missingToMin ?? 0) > (event.pendingRequests ?? 0) &&
  !event.recommendedUntil
