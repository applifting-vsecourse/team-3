import { z } from "zod"

import type { BadgeStatus } from "@/components/StatusBadge/StatusBadge"
import { inSentence } from "@/lib/inSentence"
import {
  missingLabel,
  occupancyBesideBadge,
  occupancyCount,
  occupancyState,
  occupancySummary,
} from "@/lib/occupancy"
import { requestCountLabel, requestsWaitingLabel, waitVerb } from "@/lib/requestCount"

import type { MyEvent } from "@/features/events/api/eventSchemas"
import {
  capacityStatus,
  formatStartInSentence,
  isEventInProgress,
  isEventOver,
} from "@/features/events/lib/formatEvent"

/**
 * Přihlášen (C-01): requests waiting for approval on top, apart from the
 * places I have, then the full events I wait for a place at (PO-08, #547) –
 * no place and no request, so neither of the two. A cancelled event is none
 * of them (#183): it goes to its own section at the end, whether I had a place
 * or only asked for one; one I only waited for has nothing left to wait for.
 */
export function attendingSections(events: MyEvent[]): {
  pending: MyEvent[]
  approved: MyEvent[]
  waitlisted: MyEvent[]
  cancelled: MyEvent[]
} {
  const happening = events.filter((event) => event.status !== "cancelled")
  return {
    pending: happening.filter((event) => event.myParticipation === "pending"),
    approved: happening.filter((event) => event.myParticipation === "approved"),
    waitlisted: happening.filter((event) => event.myParticipation === null && event.isOnWaitlist),
    cancelled: events.filter(
      (event) => event.status === "cancelled" && event.myParticipation !== null,
    ),
  }
}

/**
 * The line under „Čekám na místo“ (PO-08, review #550): it claims the events are full only
 * while they are – once a place is free, it says so, so nobody skips the detail thinking it is
 * still full. First come, first served, but not where the organizer approves (#53, review of the
 * waiting list's texts): with such an event among them no place is promised to the first one.
 */
export function waitlistNote(events: Pick<MyEvent, "isFull" | "approvalMode">[]): string {
  const hasApproval = events.some((event) => event.approvalMode === "approval")
  const free = events.filter((event) => !event.isFull).length
  if (free === 0) {
    const full = events.length === 1 ? "Akce je plná" : "Akce jsou plné"
    return hasApproval
      ? `${full}. Až se místo uvolní, dáme ti vědět.`
      : `${full}. Až se místo uvolní, dáme ti vědět – dostane ho, kdo se přihlásí první.`
  }
  const where =
    events.length === 1 ? "Na akci" : free === events.length ? "Na akcích" : "Na některé z akcí"
  return hasApproval
    ? `${where} se uvolnilo místo.`
    : `${where} se uvolnilo místo. Dostane ho, kdo se přihlásí první.`
}

/**
 * „Jdu · chybí 2 do minima“ / „Jdu · koná se“ (PO-06, #533) / „Čeká na schválení“; a cancelled
 * event says so instead (D-02a), one going on right now „Probíhá“ (#272).
 */
export function attendingStatus(event: MyEvent, now: Date = new Date()): BadgeStatus {
  if (event.status === "cancelled") return { kind: "cancelled" }
  // started: nobody joins any more, so nobody waits either (review #550, DESIGN.md › Probíhá)
  if (isEventInProgress(event, now)) return { kind: "in-progress" }
  // PO-08 (#547): no place, no request – waiting for a place on a full event
  if (event.myParticipation === null && event.isOnWaitlist) return { kind: "waitlisted" }
  return event.myParticipation === "pending"
    ? { kind: "pending" }
    : { kind: "going", missing: event.missingToMin }
}

/**
 * The numbers on a grid card in Přihlášen (Figma C-01d). „Čeká na schválení“ isn't the
 * occupancy, so beside it they say how many are missing themselves: „chybí 1 · 8 z 14 · min. 9“.
 * „Jdu · chybí 1 do minima“ already says it (#533), so beside it just „8 z 14 · min. 9“;
 * cancelled, just the count.
 */
export function attendingNumbers(event: MyEvent, now: Date = new Date()): string {
  if (event.status === "cancelled" || isEventInProgress(event, now)) return occupancyCount(event)
  return event.myParticipation === "pending" ? occupancySummary(event) : occupancyBesideBadge(event)
}

/**
 * A row card under „Čeká na schválení“ starts its line with how many are missing: „chybí 1 ·
 * 18:00 · …“ (C-01). Under „Jdu · chybí 1 do minima“ (#533) the badge says it, the line doesn't.
 */
export function attendingRowLead(event: MyEvent, now: Date = new Date()): string | undefined {
  // once it runs, nobody can join to fill it: no „chybí 1“
  return event.status !== "cancelled" &&
    event.myParticipation === "pending" &&
    event.missingToMin > 0 &&
    !isEventInProgress(event, now)
    ? missingLabel(event.missingToMin)
    : undefined
}

/**
 * The tab in the URL, as Figma names it: `?tab=prihlasen` is Přihlášen, `?tab=poradam`
 * Pořádám, `?tab=probehle` Proběhlé (#367), `?tab=ulozene` Uložené (PO-07, #546). Without one
 * (or with anything else) the page picks the tab itself (#188) — never Proběhlé nor Uložené,
 * which are only ever chosen.
 */
export const myEventsSearchSchema = z.object({
  tab: z.enum(["prihlasen", "poradam", "probehle", "ulozene"]).optional().catch(undefined),
})

export type MyEventsSearch = z.infer<typeof myEventsSearchSchema>
export type MyEventsTabName = NonNullable<MyEventsSearch["tab"]>

/**
 * Requests the organizer can still decide: none on a cancelled event, and none once it runs —
 * the API refuses approving and declining then (EVENT_STARTED, review #323).
 */
export const requestsToDecide = (event: MyEvent, now: Date = new Date()): number =>
  event.status === "cancelled" || isEventInProgress(event, now) ? 0 : (event.pendingRequests ?? 0)

/** How soon an event below its minimum needs the organizer (PO-12, #536). */
export const SOON_MS = 48 * 60 * 60 * 1000

/** Starts within 48 h, hasn't started yet and is still below its minimum (#536). */
export const isShortSoon = (event: MyEvent, now: Date): boolean => {
  const untilStart = event.startsAt.getTime() - now.getTime()
  return (
    event.status !== "cancelled" &&
    untilStart > 0 &&
    untilStart <= SOON_MS &&
    occupancyState(event) === "missing"
  )
}

/** A tab's events as far as they are known: still loading, or loaded (`events`), or failed. */
type TabData = { events?: MyEvent[]; isPending: boolean }

/**
 * The chip `/moje/akce` opens on without `?tab` (#188, #304): Pořádám while something there needs
 * the organizer (requests, an event soon short of people) — known as soon as Pořádám is — or when there is nothing to go
 * to and something to run; otherwise Přihlášen. Undefined while it can't be told yet. The
 * „nothing“ and „something“ are what the tabs count (cancelled events left out); a tab that
 * failed to load counts as unknown, so it never sends anyone to Pořádám.
 */
export function initialMyEventsTab(
  attending: TabData,
  organizing: TabData,
  now: Date = new Date(),
): MyEventsTabName | undefined {
  // what „Vyžaduje pozornost“ lists: requests, or an event in 48 h short of people (QA-A242)
  if (organizing.events?.some((event) => requestsToDecide(event) > 0 || isShortSoon(event, now))) {
    return "poradam"
  }
  if (attending.isPending || organizing.isPending) return undefined
  const going = attending.events && attendingSections(attending.events)
  // waiting for a place is going somewhere too: a freed place is there (QA-A241)
  const isAttendingNothing =
    going !== undefined &&
    going.pending.length + going.approved.length + going.waitlisted.length === 0
  const isOrganizingSomething =
    organizing.events !== undefined && organizingSections(organizing.events).upcoming.length > 0
  return isAttendingNothing && isOrganizingSomething ? "poradam" : "prihlasen"
}

/** Pořádám (C-02): the occupancy, „Zrušeno“ for a cancelled event, „Probíhá“ while it runs (#272). */
export function organizingStatus(event: MyEvent, now: Date = new Date()): BadgeStatus {
  if (event.status === "cancelled") return { kind: "cancelled" }
  return isEventInProgress(event, now) ? { kind: "in-progress" } : capacityStatus(event)
}

/**
 * What the organizer needs next to the occupancy badge on a grid card (Figma C-02d): the
 * occupancy with the minimum and the requests to decide — „4 z 5 · min. 3 · 2 žádosti“,
 * „3 z 12 · min. 4“, „8 z 8 · min. 6“. The badge says „Chybí 1“, so the line doesn't.
 */
export function organizingNumbers(event: MyEvent, now: Date = new Date()): string {
  if (event.status === "cancelled") return occupancyCount(event)
  const requests = requestsToDecide(event, now)
  const occupancy = occupancyBesideBadge(event)
  return requests > 0 ? `${occupancy} · ${requestCountLabel(requests)}` : occupancy
}

/** A row card in Pořádám ends with the requests instead of the place: „18:00 · 2 žádosti čekají“ (C-02). */
export function organizingRowTail(event: MyEvent, now: Date = new Date()): string | undefined {
  const requests = requestsToDecide(event, now)
  return requests > 0 ? requestsWaitingLabel(requests) : undefined
}

/** Pořádám (C-02, decided 4. 11.): Nadcházející, then Zrušené, each soonest first as the API sends them. */
export function organizingSections(events: MyEvent[]): {
  upcoming: MyEvent[]
  cancelled: MyEvent[]
} {
  return {
    upcoming: events.filter((event) => event.status !== "cancelled"),
    cancelled: events.filter((event) => event.status === "cancelled"),
  }
}

/**
 * The band's line in Přihlášen (Figma C-01d): what the tab holds, and the nearest event I go
 * to or wait for — „Nejbližší: florbal v sobotu v 19:00.“ Cancelled ones don't count.
 */
export function attendingLine(events: MyEvent[] | undefined, now: Date): string {
  const line = "Akce, kam jdeš, a ty, kde čekáš na schválení."
  const nearest = events
    ?.filter((event) => event.status !== "cancelled" && event.startsAt > now)
    .toSorted((a, b) => a.startsAt.getTime() - b.startsAt.getTime())[0]
  if (!nearest) return line
  return `${line} Nejbližší: ${inSentence(nearest.activity.name)} ${formatStartInSentence(nearest.startsAt, now)}.`
}

/** The band's line in Pořádám (Figma C-02d): „… Na schválení čekají 4 žádosti.“ when any wait. */
export function organizingLine(events: MyEvent[] | undefined, now: Date = new Date()): string {
  const line = "Akce, které pořádáš, od nejbližší."
  const total = (events ?? []).reduce((sum, event) => sum + requestsToDecide(event, now), 0)
  if (total === 0) return line
  return `${line} Na schválení ${waitVerb(total)} ${requestCountLabel(total)}.`
}

/**
 * Uložené (PO-07, #546; #80, decided 7. 12.): what is still ahead, and apart what is over or
 * cancelled — it stays, so a bookmark is found again after the event, but it is no longer
 * something to go to (Figma C-08: „Proběhlé a zrušené“). The tab counts both.
 */
export function savedSections(
  events: MyEvent[],
  now: Date = new Date(),
): { ahead: MyEvent[]; gone: MyEvent[] } {
  const isGone = (event: MyEvent) => event.status === "cancelled" || isEventOver(event, now)
  return {
    ahead: events.filter((event) => !isGone(event)),
    gone: events.filter(isGone),
  }
}

/**
 * Uložené (PO-07, #546): a saved event is not mine yet, so its card shows the occupancy like
 * /akce (undefined: the card's own badge) — unless I have a place or a request there after all,
 * then „Jdu“ / „Čeká na schválení“ as in Přihlášen, and „Probíhá“ while it runs (#272). Only
 * for what is still ahead: a past or cancelled one has its own card (`savedSections`, #80).
 */
export function savedStatus(event: MyEvent, now: Date = new Date()): BadgeStatus | undefined {
  if (isEventInProgress(event, now)) return { kind: "in-progress" }
  return event.myParticipation ? attendingStatus(event, now) : undefined
}
