import { occupancyInBand } from "@/lib/occupancy"
import { requestCountLabel, requestsWaitingLabel, waitVerb } from "@/lib/requestCount"

import type { MyEvent } from "@/features/events/api/eventSchemas"
import { formatStartInSentence } from "@/features/events/lib/formatEvent"
import { MANAGEMENT_ANCHORS } from "@/features/events/lib/manageEvent"
import { isShortSoon, requestsToDecide } from "@/features/events/lib/myEvents"
import type { MyGroup } from "@/features/groups/api/groupSchemas"
import { myGroupsSections } from "@/features/groups/lib/myGroups"
import { isPromotionOffered } from "@/features/premium/lib/promotionOffer"

/**
 * A row of „Vyžaduje pozornost“ on Pořádám (#536): what it is about and why it is there.
 */
export type AttentionRow = {
  kind: "event" | "group"
  id: string
  title: string
  /** „2 žádosti čekají“, „zítra v 18:00, do minima chybí 2“, „1 žádost o členství čeká“ */
  reason: string
  /**
   * Where on the event's detail the row leads (#557: the management is part of the detail):
   * the requests when some wait, otherwise its top. None for a group.
   */
  anchor?: (typeof MANAGEMENT_ANCHORS)["requests"]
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
    // short of people: the top of the detail, where sharing and promoting are
    anchor: requests > 0 ? MANAGEMENT_ANCHORS.requests : undefined,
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

/**
 * Whether Pořádám shows the tip about promoting: only to who has an event ahead that is short of
 * people and may be promoted, so its detail really offers it.
 */
export const canUsePromotionTip = (
  events: MyEvent[],
  viewerId: string,
  options?: Parameters<typeof isPromotionOffered>[2],
): boolean =>
  events.some((event) => {
    const visibility = event.membersOnly || event.isPrivate ? "limited" : "public"
    return isPromotionOffered({ ...event, visibility }, viewerId, options)
  })
