import { shareNudgeLabel } from "@/lib/occupancy"

import type { EventDetail } from "@/features/events/api/eventSchemas"

/**
 * The participant's next step on an event still short of its minimum (PO-06, #533): „Chybí 2
 * lidi – pošli odkaz kamarádům.“ — with the detail's own share button as the main action. Only
 * for who has a place in a published event that hasn't started: once it runs nobody can join
 * (EVENT_STARTED), and a request isn't a place yet. Not for who manages the event: their own
 * next step (OrganizerAction, #557) already is the main „Sdílet odkaz“ — never two of them.
 * Null otherwise.
 */
export function shareNudge(
  event: Pick<
    EventDetail,
    "status" | "myParticipation" | "missingToMin" | "startsAt" | "canManage"
  >,
  now: Date,
): string | null {
  const isFillable =
    !event.canManage &&
    event.status === "published" &&
    event.myParticipation === "approved" &&
    event.missingToMin > 0 &&
    event.startsAt > now
  return isFillable ? shareNudgeLabel(event.missingToMin) : null
}
