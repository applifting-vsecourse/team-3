import { z } from "zod"

import type { ImageFieldValue } from "@/components/ImageField/ImageField"
import { DAY_MS } from "@/lib/time"

import {
  EVENT_ADDRESS_MAX_LENGTH,
  EVENT_DESCRIPTION_MAX_LENGTH,
  EVENT_LEVELS,
  EVENT_MAX_PARTICIPANTS,
  EVENT_MAX_PRICE_CZK,
  EVENT_TITLE_MAX_LENGTH,
  WHAT_TO_BRING_MAX_LENGTH,
} from "@/features/events/api/eventSchemas"
import { CLOCK_TIME_ERROR, normalizeClockTime } from "@/features/events/lib/clockTime"
import { eventTimes } from "@/features/events/lib/pragueTime"

/** How far ahead an event may start, as the API (`MAX_START_AHEAD_DAYS`). */
const MAX_START_AHEAD_MS = 730 * DAY_MS

export const MEMBERS_ONLY_LOCKED =
  "Všechny akce jen pro členy zdarma už máš založené. Další jde založit s tarifem Plus."

/** What the organizer can do when the people in don't fit a lower maximum, as the API says it. */
const MAX_FLOOR_NEXT_STEP = "Když se všichni nevejdou, napiš jim nebo někoho odeber ve správě akce."

const count = (name: string) =>
  z
    .string()
    .trim()
    .min(1, `Vyplň ${name}`)
    // −1 is a whole number: it gets „musí být aspoň 1“ below, not „Zadej celé číslo“
    .regex(/^-?\d+$/, "Zadej celé číslo")
    .refine(
      (value) => Number(value) >= 1,
      `${name[0]!.toUpperCase()}${name.slice(1)} musí být aspoň 1`,
    )
    .refine((value) => Number(value) <= EVENT_MAX_PARTICIPANTS, `Nejvýš ${EVENT_MAX_PARTICIPANTS}`)

/** Keep raw text while editing; normalize both fields before comparing times
 * or converting to Prague instants, including a submit without a blur. */
const clockTime = (requiredMessage?: string) =>
  z
    .string()
    .trim()
    .superRefine((value, context) => {
      if (!value) {
        if (requiredMessage) context.addIssue({ code: "custom", message: requiredMessage })
      } else if (normalizeClockTime(value) === null) {
        context.addIssue({ code: "custom", message: CLOCK_TIME_ERROR })
      }
    })
    .transform((value) => normalizeClockTime(value) ?? "")

/** Empty is 0; whether they fit the maximum is `capacityIssue`'s question. */
const offAppCountField = z
  .string()
  .trim()
  .regex(/^(-?\d+)?$/, "Zadej celé číslo")
  .refine((value) => Number(value) >= 0, "Počet nemůže být záporný")
  .refine((value) => Number(value) <= EVENT_MAX_PARTICIPANTS, `Nejvýš ${EVENT_MAX_PARTICIPANTS}`)

/** The typed number of people off the app; empty is 0, null while it isn't a valid number. */
export const offAppNumber = (value: string): number | null =>
  value.trim() === "" ? 0 : /^\d+$/.test(value.trim()) ? Number(value) : null

/**
 * Why the maximum can't go lower, the API's words: the approved alone, or everyone who goes with
 * how many from the app and how many outside it.
 */
export const maxFloorMessage = (approvedCount: number, offAppCount: number): string =>
  offAppCount === 0
    ? `Maximum nejde snížit pod počet přihlášených (${approvedCount})`
    : `Maximum nejde snížit pod počet lidí, kteří jdou (${approvedCount + offAppCount}: ${approvedCount} z aplikace a ${offAppCount} mimo ni)`

const eventFormFields = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Vyplň název akce")
    .max(EVENT_TITLE_MAX_LENGTH, `Název může mít nejvýš ${EVENT_TITLE_MAX_LENGTH} znaků`),
  activityId: z.string().min(1, "Vyber aktivitu"),
  localityId: z.string().min(1, "Vyber lokalitu"),
  place: z.object({ lat: z.number(), lng: z.number() }).nullable(),
  address: z
    .string()
    .trim()
    .min(1, "Vyplň adresu")
    .max(EVENT_ADDRESS_MAX_LENGTH, `Adresa může mít nejvýš ${EVENT_ADDRESS_MAX_LENGTH} znaků`),
  /** A Prague day, `YYYY-MM-DD`. */
  day: z.string().min(1, "Akce potřebuje datum"),
  /** A typed 24-hour time, normalized to `HH:mm`, Prague time. */
  start: clockTime("Vyplň začátek"),
  /** Optional; earlier than the start means the next day. */
  end: clockTime(),
  minParticipants: count("minimum"),
  /** Optional: empty means no maximum. */
  maxParticipants: z.union([z.literal(""), count("maximum")]),
  offAppCount: offAppCountField,
  approvalMode: z.enum(["open", "approval"]),
  /** An e-mail for each sign-up; only for an open event. */
  emailOnJoin: z.boolean(),
  visibility: z.enum(["public", "members"]),
  description: z
    .string()
    .trim()
    .max(
      EVENT_DESCRIPTION_MAX_LENGTH,
      `Popis může mít nejvýš ${EVENT_DESCRIPTION_MAX_LENGTH} znaků`,
    ),
  /** A refused file never gets here (`onRefuse`). */
  image: z.custom<ImageFieldValue>(),
  /** Not given, free, or a price per person in `price`. */
  priceKind: z.enum(["none", "free", "paid"]),
  price: z.string().trim(),
  level: z.enum(["none", ...EVENT_LEVELS]),
  whatToBring: z
    .string()
    .trim()
    .max(WHAT_TO_BRING_MAX_LENGTH, `Nejvýš ${WHAT_TO_BRING_MAX_LENGTH} znaků`),
})

/** What is typed in the form, as it is: switching „Pořádá“ carries it over. */
export type EventFormValues = z.input<typeof eventFormFields>

/** What's wrong with a typed price, or null; only a paid event has one. */
export function priceProblem(
  priceKind: EventFormValues["priceKind"],
  price: string,
): string | null {
  if (priceKind !== "paid") return null
  if (!price) return "Vyplň cenu, nebo zvol „Zdarma“ či „Neuvádět“"
  if (!/^\d+$/.test(price)) return "Zadej cenu celými korunami"
  if (Number(price) < 1) return "Cena musí být aspoň 1 Kč, jinak zvol „Zdarma“"
  if (Number(price) > EVENT_MAX_PRICE_CZK) {
    return `Nejvýš ${EVENT_MAX_PRICE_CZK.toLocaleString("cs-CZ")} Kč`
  }
  return null
}

export type CapacityIssue = { path: "offAppCount" | "maxParticipants"; message: string }

/**
 * The approved and the people off the app together never above the maximum, as the API
 * (`capacityChangeProblem`). More people off the app than fit is the off-app field's error,
 * anything else (a lowered maximum) the maximum's. `initialOffAppCount`: the saved number,
 * used while the typed one isn't a number.
 */
export function capacityIssue(
  values: Pick<EventFormValues, "maxParticipants" | "minParticipants" | "offAppCount">,
  approvedCount: number,
  initialOffAppCount: number,
): CapacityIssue | null {
  if (!/^\d+$/.test(values.maxParticipants.trim())) return null
  const max = Number(values.maxParticipants)
  if (max < Number(values.minParticipants)) return null
  const offApp = offAppNumber(values.offAppCount) ?? initialOffAppCount
  if (max >= approvedCount + offApp) return null
  if (offApp > initialOffAppCount && max >= approvedCount) {
    const room = max - approvedCount
    return {
      path: "offAppCount",
      message:
        room === 0
          ? "Místa už zabrali přihlášení z aplikace, lidi mimo aplikaci přidat nejde"
          : `Mimo aplikaci můžeš zadat nejvýš ${room}, víc míst akce nemá`,
    }
  }
  return {
    path: "maxParticipants",
    message: `${maxFloorMessage(approvedCount, offApp)}. ${MAX_FLOOR_NEXT_STEP}`,
  }
}

/** The start can be checked only once the day and a valid start are typed. */
const startOf = (values: EventFormValues): Date | null =>
  !values.day || normalizeClockTime(values.start) === null
    ? null
    : eventTimes(values.day, values.start, "").startsAt

const isSameStartAndEnd = (values: EventFormValues): boolean =>
  Boolean(values.end) &&
  normalizeClockTime(values.end) !== null &&
  normalizeClockTime(values.start) !== null &&
  values.end === values.start

/**
 * When editing, the maximum can't go below the people already in: `approvedCount` and the
 * people off the app, `initialOffAppCount` of them saved.
 */
export const buildEventFormSchema = (
  approvedCount: number,
  initialOffAppCount: number,
  isMembersOnlyLocked = false,
) =>
  eventFormFields.superRefine((values, context) => {
    const issue = (path: keyof EventFormValues, message: string) =>
      context.addIssue({ code: "custom", path: [path], message })
    const price = priceProblem(values.priceKind, values.price)
    if (price) issue("price", price)
    if (values.place === null) issue("place", "Vyber místo na mapě")
    const startsAt = startOf(values)
    if (startsAt && startsAt <= new Date()) issue("start", "Termín musí být v budoucnosti")
    // a hobby meet-up more than two years ahead is a typo, as the API says
    if (startsAt && startsAt.getTime() > Date.now() + MAX_START_AHEAD_MS) {
      issue("day", "Termín může být nejvýš 2 roky dopředu")
    }
    if (isSameStartAndEnd(values)) issue("end", "Konec musí být jiný než začátek")
    if (
      values.maxParticipants !== "" &&
      Number(values.maxParticipants) < Number(values.minParticipants)
    ) {
      issue("maxParticipants", "Maximum nesmí být menší než minimum")
    }
    // said at the field, before the API's 402
    if (isMembersOnlyLocked && values.visibility === "members") {
      issue("visibility", MEMBERS_ONLY_LOCKED)
    }
    const capacity = capacityIssue(values, approvedCount, initialOffAppCount)
    if (capacity) issue(capacity.path, capacity.message)
  })
