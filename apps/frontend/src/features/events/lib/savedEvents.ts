import type { EventDetail } from "@/features/events/api/eventSchemas"
import { isEventOver } from "@/features/events/lib/formatEvent"

/**
 * Whether the detail offers „Uložit akci“ (PO-07, #546): a published event that isn't over,
 * where the API would take it — and always one already saved, so it can be taken back whatever
 * happened to it since. Only for a signed-in viewer who sees the event as a member would (the
 * superadmin outside a members-only event's group gets 403 MEMBERS_ONLY).
 */
export function canSaveEvent(
  event: Pick<EventDetail, "status" | "saved" | "startsAt" | "endsAt">,
  viewer: { isSignedIn: boolean; isOutsideGroup: boolean },
  now: Date = new Date(),
): boolean {
  if (!viewer.isSignedIn || viewer.isOutsideGroup) return false
  if (event.saved) return true
  return event.status === "published" && !isEventOver(event, now)
}
