import type { CapacityStatus } from "@/components/StatusBadge/StatusBadge"
import { inSentence } from "@/lib/inSentence"
import { missedMinimumLabel, takenCount, wasHeld } from "@/lib/occupancy"
import { DAY_MS, MINUTE_MS, PRAGUE_TZ } from "@/lib/time"

import {
  PUBLIC_EVENTS_LIMIT,
  type GroupEvent,
  type PublicEvent,
} from "@/features/events/api/eventSchemas"

const startFormat = new Intl.DateTimeFormat("cs-CZ", {
  timeZone: PRAGUE_TZ,
  weekday: "short",
  day: "numeric",
  month: "numeric",
  hour: "numeric",
  minute: "2-digit",
})

/**
 * The parts of a start, in Prague time — every format below is built from them, so the
 * code splitting a date exists once.
 */
function startParts(date: Date): { weekday: string; day: string; month: string; time: string } {
  const parts = startFormat.formatToParts(date)
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? ""
  return {
    weekday: get("weekday"),
    day: get("day"),
    month: get("month"),
    time: `${get("hour")}:${get("minute")}`,
  }
}

const capitalize = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}`

/** A past event's day on its card (Karta akce/Proběhlá řádek): „Po 19. 10.“ */
export function formatEventDay(date: Date): string {
  const { weekday, day, month } = startParts(date)
  return `${capitalize(weekday)} ${day}. ${month}.`
}

// The weekday as a sentence needs it (QA-16), never „v po 12. 10.“ or „do po 2. 11.“:
// „v/ve“ + the locative, „do“ + the genitive.
const WEEKDAY_IN_SENTENCE: Record<string, { on: string; until: string }> = {
  po: { on: "v pondělí", until: "do pondělí" },
  út: { on: "v úterý", until: "do úterý" },
  st: { on: "ve středu", until: "do středy" },
  čt: { on: "ve čtvrtek", until: "do čtvrtka" },
  pá: { on: "v pátek", until: "do pátku" },
  so: { on: "v sobotu", until: "do soboty" },
  ne: { on: "v neděli", until: "do neděle" },
}

function dayInSentence(date: Date, preposition: "on" | "until"): string {
  const { weekday, day, month } = startParts(date)
  const words = WEEKDAY_IN_SENTENCE[weekday.toLocaleLowerCase("cs")]
  const fallback = `${preposition === "on" ? "v" : "do"} ${weekday}`
  return `${words?.[preposition] ?? fallback} ${day}. ${month}.`
}

/** „Akce proběhla v pondělí 12. 10.“, „ve středu 14. 10.“ */
export const formatOnEventDay = (date: Date): string => dayInSentence(date, "on")

/** „Hodnotit jde … do pondělí 2. 11.“, „do středy 4. 11.“ */
export const formatUntilDay = (date: Date): string => dayInSentence(date, "until")

/** „Do pátku 23. 10., 18:30“: until when a topping or a promotion runs, in the detail's facts. */
export const formatUntil = (date: Date): string =>
  `${capitalize(formatUntilDay(date))}, ${startParts(date).time}`

/** "Pá 23. 10. · 17:30" */
export function formatEventStart(date: Date): string {
  return `${formatEventDay(date)} · ${startParts(date).time}`
}

const timeFormat = new Intl.DateTimeFormat("cs-CZ", {
  timeZone: PRAGUE_TZ,
  hour: "numeric",
  minute: "2-digit",
})

/** The date tile on a card (Figma Karta akce › Datum): „Pá“, „23“, „18:30“. */
export function eventDateParts(date: Date): { weekday: string; day: string; time: string } {
  const { weekday, day, time } = startParts(date)
  return { weekday: capitalize(weekday), day, time }
}

const dayFormat = new Intl.DateTimeFormat("cs-CZ", {
  timeZone: PRAGUE_TZ,
  dateStyle: "short",
})

const yearFormat = new Intl.DateTimeFormat("cs-CZ", { timeZone: PRAGUE_TZ, year: "numeric" })

/**
 * When an event happens, on its detail: "Pá 23. 10. · 17:30–19:30", with the
 * end's day when it ends on another day ("Pá 23. 10. · 22:00 – So 24. 10. · 2:00").
 * `hasYear` for the „Kdy“ row (Figma A-05, A-05d): "Ne 25. 10. 2026 · 18:00–20:00".
 */
export function formatEventTime(
  startsAt: Date,
  endsAt: Date | null,
  { hasYear = false }: { hasYear?: boolean } = {},
): string {
  const at = (date: Date) =>
    hasYear
      ? `${formatEventDay(date)} ${yearFormat.format(date)} · ${startParts(date).time}`
      : formatEventStart(date)
  const start = at(startsAt)
  if (!endsAt) return start
  if (dayFormat.format(startsAt) === dayFormat.format(endsAt)) {
    return `${start}–${timeFormat.format(endsAt)}`
  }
  return `${start} – ${at(endsAt)}`
}

const dayMonthFormat = new Intl.DateTimeFormat("cs-CZ", {
  timeZone: PRAGUE_TZ,
  day: "numeric",
  month: "numeric",
})

/** When the organizer wrote to the participants (#176, Figma A-05c): "pá 23. 10. v 16:20", Prague time. */
export function formatMessageTime(date: Date): string {
  const { weekday, day, month, time } = startParts(date)
  return `${weekday} ${day}. ${month}. v ${time}`
}

/** When an event starts, inside a sentence of the request dialog (#175): "pá 23. 10. v 17:30". */
export function formatRequestEventStart(date: Date): string {
  const { weekday, day, month, time } = startParts(date)
  return `${weekday} ${day}. ${month}. v ${time}`
}

const pragueDayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: PRAGUE_TZ })
const pragueDay = (date: Date): number => Date.parse(pragueDayFormat.format(date))

const offsetFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: PRAGUE_TZ,
  timeZoneName: "longOffset",
})

/** Prague's offset from UTC at that moment, in minutes (60 in winter, 120 in summer). */
function pragueOffsetMinutes(date: Date): number {
  const name = offsetFormat.formatToParts(date).find((part) => part.type === "timeZoneName")
  const match = /GMT([+-])(\d{2}):(\d{2})/.exec(name?.value ?? "")
  if (!match) return 0
  return (match[1] === "-" ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3]))
}

/** Midnight at the end of the Prague day the moment falls on. */
export function endOfPragueDay(date: Date): Date {
  const nextDayUtc = pragueDay(date) + DAY_MS
  return new Date(nextDayUtc - pragueOffsetMinutes(new Date(nextDayUtc)) * MINUTE_MS)
}

/**
 * Whether an event is over: past its end, or — without one — past the end of its day. An
 * 18:00 event with no end time is still going at 18:05 (review #269), so it doesn't read
 * „Akce proběhla“ while people are there. One rule with the API (#272, backend
 * modules/event/domain/event-over.ts): rating, the group's Proběhlé, /akce › Proběhlé.
 */
export const isEventOver = (event: { startsAt: Date; endsAt: Date | null }, now: Date): boolean =>
  (event.endsAt ?? endOfPragueDay(event.startsAt)) <= now

/**
 * Started and not over yet (#272): still where the user goes (Moje akce, Kam jdu, the group's
 * upcoming events), but nobody joins or leaves any more (EVENT_STARTED) — „Probíhá“ instead of
 * the occupancy, so the card doesn't look like one to sign up for (review #323).
 */
export const isEventInProgress = (
  event: { startsAt: Date; endsAt: Date | null; status?: string },
  now: Date,
): boolean => event.status !== "cancelled" && event.startsAt <= now && !isEventOver(event, now)
// „v pondělí“… with the preposition each day takes
const ON_WEEKDAY = [
  "v neděli",
  "v pondělí",
  "v úterý",
  "ve středu",
  "ve čtvrtek",
  "v pátek",
  "v sobotu",
]

/**
 * When an event starts, said as in a sentence (Figma C-01d: „Nejbližší: florbal v sobotu
 * v 19:00“): „dnes v 19:00“, „zítra v 19:00“, the weekday within a week, else „23. 10. v 19:00“.
 */
export function formatStartInSentence(date: Date, now: Date): string {
  const days = Math.round((pragueDay(date) - pragueDay(now)) / DAY_MS)
  const time = timeFormat.format(date)
  if (days === 0) return `dnes v ${time}`
  if (days === 1) return `zítra v ${time}`
  if (days > 1 && days < 7) {
    return `${ON_WEEKDAY[new Date(pragueDay(date)).getUTCDay()]} v ${time}`
  }
  const parts = dayMonthFormat.formatToParts(date)
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? ""
  return `${get("day")}. ${get("month")}. v ${time}`
}

// a Prague day `YYYY-MM-DD` is read as a UTC date, so the time zone can't move it
const formDayFormat = new Intl.DateTimeFormat("cs-CZ", {
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "numeric",
  year: "numeric",
})

/** "Po 2. 11. 2026", a day in the event form (Figma D-01: Datum). */
export function formatDay(day: string): string {
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number)
  const label = formDayFormat.format(new Date(Date.UTC(year, month - 1, date)))
  return `${label.charAt(0).toUpperCase()}${label.slice(1)}`
}

export const approvalModeLabel = (mode: "open" | "approval"): string =>
  // Figma A-05d: what it means for whoever joins, not just the mode
  mode === "open" ? "Bez schválení – kdo se přihlásí, je na akci" : "Se schválením organizátora"

/**
 * The place's name is the address up to the first comma
 * („Kavárna Pražírna, Dělnická 12, Praha 7“ → „Kavárna Pražírna“).
 * A separate placeName field may come with the event form (#40).
 */
export const placeName = (address: string): string => address.split(",")[0]?.trim() ?? address

export function capacityStatus(event: PublicEvent): CapacityStatus {
  if (event.isFull) return { kind: "full" }
  if (event.missingToMin > 0) return { kind: "missing", missing: event.missingToMin }
  return { kind: "free", freeSpots: event.freeSpots }
}

/**
 * A past event on the group's page (A-08e), who came: „sešlo se 6“,
 * „sešli se 3“, „sešel se 1“; below its minimum why it didn't take place
 * (#61): „do minima chyběli 2 lidé“. That it was members-only is the card's tag (QA-13).
 */
export function pastEventFacts(event: GroupEvent): string {
  // the people off the app came too (#556); members-only is the card's tag (QA-13)
  const count = takenCount(event)
  if (!wasHeld(event)) return inSentence(missedMinimumLabel(event))
  return count === 1
    ? "sešel se 1"
    : count >= 2 && count <= 4
      ? `sešli se ${count}`
      : `sešlo se ${count}`
}

/**
 * Button of a filter panel: "Zobrazit 1 akci", "Zobrazit 3 akce", "Zobrazit 24 akcí";
 * "Zobrazit akce" until the count for the current choice is known.
 */
export function showEventsLabel(count: number | undefined): string {
  if (count === undefined) return "Zobrazit akce"
  // the API's limit: there may be more (#57)
  if (count >= PUBLIC_EVENTS_LIMIT) return `Zobrazit víc než ${PUBLIC_EVENTS_LIMIT} akcí`
  if (count === 1) return "Zobrazit 1 akci"
  if (count >= 2 && count <= 4) return `Zobrazit ${count} akce`
  return `Zobrazit ${count} akcí`
}

/** The count above Proběhlé (#61, Figma A-02h): „1 proběhlá akce“, „4 proběhlé akce“, „5 proběhlých akcí“. */
export function pastEventCountLabel(count: number, hasMore?: boolean): string {
  if (hasMore ?? count >= PUBLIC_EVENTS_LIMIT) {
    return `Víc než ${hasMore ? count : PUBLIC_EVENTS_LIMIT} proběhlých akcí`
  }
  if (count === 1) return "1 proběhlá akce"
  if (count >= 2 && count <= 4) return `${count} proběhlé akce`
  return `${count} proběhlých akcí`
}

/**
 * A past event's average on its card (#61), with its count as DESIGN.md › Copy wants:
 * „★ 4,5 (3 hodnocení)“; nothing without ratings.
 */
export function eventRatingLabel(
  rating: { average: number | null; count: number } | null | undefined,
): string | undefined {
  if (!rating || rating.count === 0 || rating.average === null) return undefined
  return `★ ${rating.average.toLocaleString("cs-CZ", { maximumFractionDigits: 1 })} (${rating.count} hodnocení)`
}

/**
 * Why an event is in „Od dobře hodnocených“ (PO-04, #532): whose rating it is and how many
 * ratings make it, so 3 ratings don't read like 40 — „Organizátor · ★ 4,6 (12 hodnocení)“, a
 * group's event „Skupina · …“ (its rating is the group's). Nothing without ratings.
 */
export function organizerRatingLabel(event: {
  group: { id: string } | null
  organizerRating?: { average: number | null; count: number } | null
}): string | undefined {
  const rating = eventRatingLabel(event.organizerRating)
  if (!rating) return undefined
  return `${event.group ? "Skupina" : "Organizátor"} · ${rating}`
}

/**
 * "1 akce", "3 akce", "24 akcí". `hasMore` where the list knows whether more follow (#374):
 * "Víc než 400 akcí" after two pages; without it "Víc než 200 akcí" at the API's limit (#57).
 */
export function eventCountLabel(count: number, hasMore?: boolean): string {
  if (hasMore ?? count >= PUBLIC_EVENTS_LIMIT) {
    return `Víc než ${hasMore ? count : PUBLIC_EVENTS_LIMIT} akcí`
  }
  if (count === 1) return "1 akce"
  if (count >= 2 && count <= 4) return `${count} akce`
  return `${count} akcí`
}

/**
 * The detail stays out of search results (QA-A431): „jen přes odkaz“ and members-only events,
 * whose place, time and organizer only those with the link or in the group should find, and an
 * event that isn't available (no soft 404). While it loads nothing is decided yet.
 */
export const isEventNoIndex = (
  event: { visibility: "public" | "private" | "members" } | undefined,
  isPending: boolean,
): boolean => (event ? event.visibility !== "public" : !isPending)
