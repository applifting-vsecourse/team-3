import { takenCount } from "@/lib/occupancy"
import { requestsWaitingLabel } from "@/lib/requestCount"

import type { EventDetail } from "@/features/events/api/eventSchemas"

/**
 * Whether the organizer's management shows the requests (D-03, #53): only at
 * an event with approval that still happens. On a cancelled one nobody can
 * decide them any more, so they go (#183); who was coming stays, read-only.
 */
export function showsRequests(event: Pick<EventDetail, "approvalMode" | "status">): boolean {
  return event.approvalMode === "approval" && event.status !== "cancelled"
}

/** The one thing the management offers first (Figma D-03, D-03d, #371): a sentence and its button. */
export type EventNextStep = { action: "share" | "write"; text: string }

/**
 * What the organizer should do next, by the event's state (#371): while people are missing,
 * share the link; once it happens and someone is coming, write to them; while there is room,
 * share it on. A cancelled or started event has none — nothing is shared or written (#183).
 * `recipientCount` is who would get a message (undefined while the participants load, so the
 * step doesn't flip from sharing to writing once they arrive); `canWrite` whether the viewer
 * may write to them (the organizer, not a group's admin, #176).
 */
export function eventNextStep(
  event: Pick<EventDetail, "status" | "startsAt" | "missingToMin" | "isFull">,
  recipientCount: number | undefined,
  canWrite: boolean,
  now: Date = new Date(),
): EventNextStep | null {
  if (event.status !== "published" || event.startsAt <= now) return null
  if (event.missingToMin > 0) {
    return { action: "share", text: `Do minima chybí ${event.missingToMin}. Pošli odkaz partě.` }
  }
  if (recipientCount === undefined) return null
  if (canWrite && recipientCount > 0) {
    return {
      action: "write",
      text: "Akce se koná. Napiš účastníkům, co si vzít a kde se sejdete.",
    }
  }
  if (!event.isFull) {
    return { action: "share", text: "Akce se koná a místa ještě jsou. Pošli odkaz dál." }
  }
  return null
}

/** „1 člověk“, „3 lidé“, „5 lidí“. */
export function peopleLabel(count: number): string {
  if (count === 1) return "1 člověk"
  return count >= 2 && count <= 4 ? `${count} lidé` : `${count} lidí`
}

/**
 * „Jak to půjde dál“ under an empty list of participants (Figma D-03d – nikdo nejde, #371):
 * the steps of this event, from its own rules — how people join, its minimum, the rating after.
 */
export function eventEmptySteps(
  event: Pick<EventDetail, "approvalMode" | "missingToMin" | "approvedCount" | "offAppCount">,
): string[] {
  // the organizer may already have a place (Q12): count who is still missing (review #382)
  const toMinimum =
    event.missingToMin <= 0
      ? "Minimum je splněné, akce se koná – u akce je „Koná se“."
      : `Jakmile se přihlásí ${takenCount(event) > 0 ? "ještě " : ""}${peopleLabel(event.missingToMin)}, akce se koná – u akce se ukáže „Koná se“.`
  return [
    "Sdílej odkaz – v chatu party, ve skupině nebo na sítích.",
    event.approvalMode === "approval"
      ? "Kdo se přihlásí, objeví se v Žádostech. Schválíš ho, nebo zamítneš."
      : "Kdo se přihlásí, objeví se tady. Akce bez schválení ho počítá hned.",
    toMinimum,
    "Po akci si navzájem dáte hodnocení.",
  ]
}

/**
 * Where the organizer's part of the detail starts and its lists (#557): old links to
 * `/akce/:id/sprava`, the upozornění and the e-mails land on them.
 */
export const MANAGEMENT_ANCHORS = {
  section: "sprava",
  requests: "zadosti",
  participants: "ucastnici",
  ratings: "hodnoceni",
} as const

/** The organizer's next step on the detail (#557): the requests first, then as in the management (#371). */
export type OrganizerStep = { action: "requests" | "share" | "write"; text: string }

/**
 * What the organizer should do next on the detail (#557, PO 29. 11.): waiting requests come
 * first — nobody gets in until they are decided — then the management's own next step
 * (`eventNextStep`). Requests count only while they can still be decided.
 */
export function organizerStep(
  event: Pick<EventDetail, "approvalMode" | "status" | "startsAt" | "missingToMin" | "isFull">,
  requestCount: number | undefined,
  recipientCount: number | undefined,
  canWrite: boolean,
  now: Date = new Date(),
): OrganizerStep | null {
  const canDecide = showsRequests(event) && event.status === "published" && event.startsAt > now
  if (canDecide && requestCount !== undefined && requestCount > 0) {
    return {
      action: "requests",
      text: `${requestsWaitingLabel(requestCount)} na tvoje rozhodnutí.`,
    }
  }
  return eventNextStep(event, recipientCount, canWrite, now)
}
