import { occupancyInBand, occupancyState } from "@/lib/occupancy"
import { requestCountLabel, requestsWaitingLabel, waitVerb } from "@/lib/requestCount"

import type { MyEvent } from "@/features/events/api/eventSchemas"
import { formatStartInSentence } from "@/features/events/lib/formatEvent"
import { MANAGEMENT_ANCHORS } from "@/features/events/lib/manageEvent"
import { requestsToDecide } from "@/features/events/lib/myEvents"
import type { MyGroup } from "@/features/groups/api/groupSchemas"
import { myGroupsSections } from "@/features/groups/lib/myGroups"

/** How soon an event below its minimum needs the organizer (PO-12, #536). */
export const SOON_MS = 48 * 60 * 60 * 1000

/**
 * A row of „Vyžaduje pozornost“ on Pořádám (#536): what it is about, why it is there, and — for
 * an event short of its minimum with too few requests to fill it — the next step.
 */
export type AttentionRow = {
  kind: "event" | "group"
  id: string
  title: string
  /** „2 žádosti čekají“, „zítra v 18:00, do minima chybí 2“, „1 žádost o členství čeká“ */
  reason: string
  hint?: string
  /**
   * Where on the event's detail the row leads (#557: the management is part of the detail):
   * the requests when some wait, otherwise the management's top. None for a group.
   */
  anchor?: (typeof MANAGEMENT_ANCHORS)["requests" | "section"]
}

/** Starts within 48 h, hasn't started yet and is still below its minimum. */
const isShortSoon = (event: MyEvent, now: Date): boolean => {
  const untilStart = event.startsAt.getTime() - now.getTime()
  return (
    event.status !== "cancelled" &&
    untilStart > 0 &&
    untilStart <= SOON_MS &&
    occupancyState(event) === "missing"
  )
}

function eventRow(event: MyEvent, now: Date): AttentionRow | undefined {
  const requests = requestsToDecide(event, now)
  const isShort = isShortSoon(event, now)
  if (requests === 0 && !isShort) return undefined
  const reasons = [
    ...(requests > 0 ? [requestsWaitingLabel(requests)] : []),
    ...(isShort
      ? [`${formatStartInSentence(event.startsAt, now)}, ${occupancyInBand(event)}`]
      : []),
  ]
  return {
    kind: "event",
    id: event.id,
    title: event.title,
    reason: reasons.join(" · "),
    anchor: requests > 0 ? MANAGEMENT_ANCHORS.requests : MANAGEMENT_ANCHORS.section,
    // the requests can fill it: deciding them is the step, not sharing (D-03's „Sdílet odkaz“)
    ...(isShort && requests < event.missingToMin ? { hint: "Pošli odkaz partě." } : {}),
  }
}

/**
 * What the organizer should see first on Pořádám (PO-12, #536): the events with requests to
 * decide or starting within 48 h below their minimum — one row per event, soonest first as the
 * API sends them — then the groups I run with requests to join, by name. Empty: no block at all.
 */
export function attentionRows(
  events: MyEvent[],
  groups: MyGroup[] = [],
  now: Date = new Date(),
): AttentionRow[] {
  const eventRows = events.flatMap((event) => eventRow(event, now) ?? [])
  const groupRows = myGroupsSections(groups)
    .running.filter((group) => (group.pendingRequests ?? 0) > 0)
    .map((group): AttentionRow => {
      const requests = group.pendingRequests ?? 0
      return {
        kind: "group",
        id: group.id,
        title: group.name,
        reason: `${requestCountLabel(requests)} o členství ${waitVerb(requests)}`,
      }
    })
  return [...eventRows, ...groupRows]
}
