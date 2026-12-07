import { inSentence } from "@/lib/inSentence"
import { gatheredLabel, takenCount, wasHeld } from "@/lib/occupancy"
import { DAY_MS, PRAGUE_TZ } from "@/lib/time"

import { RATING_WINDOW_DAYS } from "@/features/events/api/ratingSchemas"
import {
  endOfPragueDay,
  formatEventDay,
  formatRequestEventStart,
  isEventOver,
  placeName,
} from "@/features/events/lib/formatEvent"

const HOUR_MS = 60 * 60 * 1000
const pragueDateFormat = new Intl.DateTimeFormat("en-CA", { timeZone: PRAGUE_TZ })

/**
 * The last moment to rate an event, as the API counts it (B-060, rating-window.ts): the end of
 * the 14th Prague calendar day after the day the event ended. An end exactly at Prague midnight
 * belongs to the day before; without an end, the day it started.
 */
export function ratingDeadline(event: { startsAt: Date; endsAt: Date | null }): Date {
  const endedAt = event.endsAt ? new Date(event.endsAt.getTime() - 1) : event.startsAt
  // the Prague date as a UTC midnight: plain calendar arithmetic, no change of time in it
  const endDay = Date.parse(pragueDateFormat.format(endedAt))
  const lastDay = endDay + RATING_WINDOW_DAYS * DAY_MS
  // noon of that date is on the same Prague day in summer and winter time
  return new Date(endOfPragueDay(new Date(lastDay + 12 * HOUR_MS)).getTime() - 1)
}

type RatableEvent = {
  startsAt: Date
  endsAt: Date | null
  // "hidden": deactivated by the superadmin (#308), only they get it; it took place for nobody
  status: "published" | "cancelled" | "hidden"
  approvedCount: number
  missingToMin: number
  organizer: { id: string }
  myParticipation: string | null
}

/**
 * Whether to offer „Ohodnotit akci“ (#66): the same rules as the API, so the link never leads to
 * a page that refuses — the user had a place and isn't the organizer, the event took place (not
 * cancelled, its minimum reached: below it the API says EVENT_NOT_HELD), it is over and the
 * window is still open.
 */
export function canRateEvent(event: RatableEvent, viewerId: string | null, now: Date): boolean {
  return (
    viewerId !== null &&
    event.organizer.id !== viewerId &&
    event.myParticipation === "approved" &&
    tookPlace(event, now) &&
    now <= ratingDeadline(event)
  )
}

type HeldEvent = {
  startsAt: Date
  endsAt: Date | null
  // "hidden": deactivated by the superadmin (#308), only they get it; it took place for nobody
  status: "published" | "cancelled" | "hidden"
  approvedCount: number
  missingToMin: number
}

/** Over, not cancelled, its minimum reached: participants could rate it (#66). */
export const tookPlace = (event: HeldEvent, now: Date): boolean =>
  event.status === "published" && wasHeld(event) && isEventOver(event, now)

/**
 * Whether to offer „Ohodnotit účastníky“ (D-05, #66): the API's rules for the organizer — the
 * one who created the event, not a group's other admin (NOT_ORGANIZER) — at an event that took
 * place, while the window is open, with someone in the app to rate.
 */
export function canRateParticipants(
  event: HeldEvent & {
    organizer: { id: string }
    /** The organizer's own place: it counts in `approvedCount`, but they don't rate themselves. */
    myParticipation?: string | null
  },
  viewerId: string | null,
  now: Date,
): boolean {
  // somebody in the app to rate besides the organizer: people off the app (#556) aren't rated,
  // as the API's rating invitation skips such an event (QA-A130)
  const others = event.approvedCount - (event.myParticipation === "approved" ? 1 : 0)
  return (
    viewerId !== null &&
    event.organizer.id === viewerId &&
    others > 0 &&
    tookPlace(event, now) &&
    now <= ratingDeadline(event)
  )
}

type BandEvent = {
  title: string
  startsAt: Date
  address: string
  locality: { name: string }
  approvedCount: number
  /** People who went outside the app (#556): they came too. */
  offAppCount: number
}

/** The rating pages' band (Figma C-03d, D-05d): „Volejbal na Letné · Po 19. 10. · místo · sešlo se 5 lidí“. */
export function ratingBandLine(event: BandEvent): string {
  return [
    event.title,
    formatEventDay(event.startsAt),
    `${placeName(event.address)}, ${event.locality.name}`,
    inSentence(gatheredLabel(takenCount(event))),
  ].join(" · ")
}

/**
 * When rating opens, said while the event is going on (PO 26. 11.: „Koukám na akci, která již
 * probíhá. Kdy můžu přidávat hodnocení a jak?“): at its end, or after its day without one —
 * when `isEventOver` turns true. „po skončení, od pá 23. 10. v 19:30“ (the sentence form, as in
 * the request dialogs, review #435) / „po skončení dne akce“.
 */
export function ratingOpensPhrase(event: { endsAt: Date | null }): string {
  return event.endsAt
    ? `po skončení, od ${formatRequestEventStart(event.endsAt)}`
    : "po skončení dne akce"
}

/**
 * What the detail's „Ohodnotit akci“ knows of the viewer's own rating (#528): the stars, null
 * when not rated yet, undefined when there is no link to show — while it loads, and when the
 * rating page would refuse anyway (QA-A086): a rating the superadmin deleted (`refusal`, as Moje
 * › Proběhlé leaves it out) or a lookup that failed.
 */
export const myEventStarsOf = (query: {
  isPending: boolean
  isError: boolean
  data?: { rating: { eventStars: number } | null; refusal: string | null }
}): number | null | undefined => {
  if (query.isPending || query.isError || query.data?.refusal) return undefined
  return query.data?.rating?.eventStars ?? null
}
