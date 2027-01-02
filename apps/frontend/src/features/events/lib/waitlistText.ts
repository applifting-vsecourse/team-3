import type { EventDetail } from "@/features/events/api/eventSchemas"

/** Closer to the start than this nobody gets a place without asking; the API decides the same. */
const ASSIGNED_UNTIL_MS = 24 * 60 * 60 * 1000

/**
 * How a freed place is given: to who waits longest by itself, on an event with approval to who
 * asks and the organizer picks, and in the last day before the start to who joins first.
 */
export type FreedPlaceRule = "assigned" | "request" | "first"

export function freedPlaceRule(
  event: Pick<EventDetail, "approvalMode" | "startsAt">,
  now: Date = new Date(),
): FreedPlaceRule {
  if (event.approvalMode === "approval") return "request"
  return event.startsAt.getTime() - now.getTime() >= ASSIGNED_UNTIL_MS ? "assigned" : "first"
}

/** Under „Čekat na místo“: what waiting brings. */
export const FULL_EVENT_NOTE: Record<FreedPlaceRule, string> = {
  assigned: "Akce je plná. Až se uvolní místo a budeš na řadě, dostaneš ho automaticky.",
  request:
    "Akce je plná. Až se místo uvolní, dáme ti vědět. Pak pošleš žádost a rozhodne organizátor.",
  first: "Akce je plná. Až se místo uvolní, dáme ti vědět. Dostane ho, kdo se přihlásí první.",
}

/** Beside „Čekám na místo“. */
export const WAITING_NOTE: Record<FreedPlaceRule, string> = {
  assigned: "Až budeš na řadě, dostaneš místo automaticky a dáme ti vědět.",
  request: "Až se místo uvolní, dáme ti vědět. Pak pošleš žádost a rozhodne organizátor.",
  first: "Až se místo uvolní, dáme ti vědět. Dostane ho, kdo se přihlásí první.",
}

/** The toast after „Čekat na místo“. */
export const WAITING_TOAST: Record<FreedPlaceRule, string> = {
  assigned: "Čekáš na místo. Až budeš na řadě, dostaneš ho automaticky.",
  request: "Čekáš na místo. Až se uvolní, dáme ti vědět.",
  first: "Čekáš na místo. Až se uvolní, dáme ti vědět.",
}
