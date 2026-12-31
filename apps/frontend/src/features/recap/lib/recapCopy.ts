import { inSentence } from "@/lib/inSentence"
import { PRAGUE_TZ } from "@/lib/time"
import { zOrZe } from "@/lib/zOrZe"

import type {
  Recap,
  RecapActivityCount,
  RecapNext,
  RecapNumbers,
  RecapPersona,
  RecapTip,
} from "@/features/recap/api/recapSchemas"

/** January first. */
export const MONTH_NAMES = [
  "leden",
  "únor",
  "březen",
  "duben",
  "květen",
  "červen",
  "červenec",
  "srpen",
  "září",
  "říjen",
  "listopad",
  "prosinec",
] as const

/** „v listopadu“ */
const MONTHS_IN = [
  "lednu",
  "únoru",
  "březnu",
  "dubnu",
  "květnu",
  "červnu",
  "červenci",
  "srpnu",
  "září",
  "říjnu",
  "listopadu",
  "prosinci",
] as const
/** „21. listopadu“ */
const MONTHS_OF = [
  "ledna",
  "února",
  "března",
  "dubna",
  "května",
  "června",
  "července",
  "srpna",
  "září",
  "října",
  "listopadu",
  "prosince",
] as const

const startFormat = new Intl.DateTimeFormat("cs-CZ", {
  timeZone: PRAGUE_TZ,
  weekday: "short",
  day: "numeric",
  month: "numeric",
  hour: "numeric",
  minute: "2-digit",
})

const dayFormat = new Intl.DateTimeFormat("cs-CZ", {
  timeZone: PRAGUE_TZ,
  day: "numeric",
  month: "numeric",
})

const capitalized = (text: string) => `${text.charAt(0).toLocaleUpperCase("cs")}${text.slice(1)}`

export const isYearPeriod = (period: string): boolean => /^\d{4}$/.test(period)

const monthOf = (period: string): string => MONTH_NAMES[Number(period.slice(5)) - 1] ?? period

/** „Listopad“ for „2026-11“, „Rok 2026“ for „2026“. */
export const periodName = (period: string): string =>
  isYearPeriod(period) ? `Rok ${period}` : capitalized(monthOf(period))

/** „Listopad 2026“, „Rok 2026“: in a list and on the shared image, where the year matters. */
export const periodLabel = (period: string): string =>
  isYearPeriod(period) ? periodName(period) : `${periodName(period)} ${period.slice(0, 4)}`

/** „listopad“, „rok 2026“: inside a sentence. */
export const periodInSentence = (period: string): string =>
  isYearPeriod(period) ? `rok ${period}` : monthOf(period)

/** „v listopadu“, „v roce 2026“ */
export const inPeriod = (period: string): string =>
  isYearPeriod(period) ? `v roce ${period}` : `v ${MONTHS_IN[Number(period.slice(5)) - 1]}`

/** „Tvůj listopad v kostce“, „Tvůj rok 2026 v kostce“ */
export const recapTitle = (period: string): string => `Tvůj ${periodInSentence(period)} v kostce`

type Forms = readonly [one: string, few: string, many: string]

const formOf = (count: number, forms: Forms): string =>
  count === 1 ? forms[0] : count >= 2 && count <= 4 ? forms[1] : forms[2]

/** „1 akce“, „3 akce“, „5 akcí“ */
export const counted = (count: number, forms: Forms): string => `${count} ${formOf(count, forms)}`

export const EVENTS: Forms = ["akce", "akce", "akcí"]
export const HOURS: Forms = ["hodina", "hodiny", "hodin"]
export const ACTIVITIES: Forms = ["aktivita", "aktivity", "aktivit"]
export const PEOPLE: Forms = ["člověk", "lidé", "lidí"]
/** „přidat 1 člověka, 3 lidi, 5 lidí“ */
const PEOPLE_TO_ADD: Forms = ["člověka", "lidi", "lidí"]
/** Places taken, not people: whoever came twice counts twice. */
export const TURNOUT: Forms = ["účast", "účasti", "účastí"]

/** My events by how they ended: „2 se konaly“, „1 se nenaplnila“. */
export const HELD: Forms = ["se konala", "se konaly", "se konalo"]
export const UNFILLED: Forms = ["se nenaplnila", "se nenaplnily", "se nenaplnilo"]

/** The word under a big number: „hodiny“ under 3. */
export const unitOf = formOf

type PersonaCopy = { name: string; line: string }

// no gendered nouns: the app doesn't know who it speaks to (DESIGN.md › Copy)
const PERSONAS: Record<RecapPersona, PersonaCopy> = {
  organizer: { name: "Hybná síla měsíce", line: "Bez tebe by se nehrálo." },
  couch: { name: "Gaučový režim", line: "Gauč tentokrát vyhrál 1 : 0." },
  starter: { name: "Rozjezd", line: "Začátek je nejtěžší. Máš ho za sebou." },
  partner: { name: "Nerozlučná dvojka", line: "Vy dva jste tým." },
  explorer: { name: "Objevitelský duch", line: "Co tě baví? Všechno." },
  team: { name: "Týmový duch", line: "Nikdy na vlastní pěst, vždycky v partě." },
  early: { name: "Ranní ptáče", line: "Než ostatní dopijí kafe, máš odehráno." },
  night: { name: "Noční sova", line: "Tvůj den začíná, když ostatní zhasínají." },
  weekend: { name: "Víkendový režim", line: "Pondělí až pátek nabíjíš." },
  regular: { name: "Stálice", line: "S tebou se dá počítat." },
}

export const personaCopy = ({ persona, kind }: Pick<Recap, "persona" | "kind">): PersonaCopy =>
  persona === "organizer" && kind === "year"
    ? { ...PERSONAS.organizer, name: "Hybná síla roku" }
    : PERSONAS[persona]

/** Why this persona: the rule the server picked it by, never a guess. Null where the line says it all. */
export function personaReason(
  recap: Pick<Recap, "persona" | "numbers" | "activities" | "organizing" | "period">,
): string | null {
  const { events, activities } = recap.numbers
  const span = `za ${periodInSentence(recap.period)}`
  switch (recap.persona) {
    case "organizer": {
      const held = recap.organizing?.held ?? 0
      return `${held} ${formOf(held, ["tvoje akce se konala", "tvoje akce se konaly", "tvých akcí se konalo"])}.`
    }
    case "starter": {
      const [first] = recap.activities
      return first
        ? `${counted(events, EVENTS)} ${span}: ${inSentence(first.activity.name)}.`
        : null
    }
    case "partner":
      return "Aspoň polovina akcí ve společnosti stejného člověka."
    case "explorer":
      return `${activities} ${formOf(activities, ["různá aktivita", "různé aktivity", "různých aktivit"])} ${span}.`
    case "team":
      return "Nejčastěji tě to táhne k týmovým sportům."
    case "early":
      return "Většina tvých akcí začínala před 9:00."
    case "night":
      return "Většina tvých akcí začínala v 19:00 nebo později."
    case "weekend":
      return "Většina tvých akcí byla o víkendu."
    case "regular":
      return `${counted(events, EVENTS)} ${span}.`
    case "couch":
      return null
  }
}

/** Under the cover: „5 akcí, 4 aktivity a 7 lidí.“, only what there was. */
export function introSentence(recap: Recap): string {
  const { events, activities } = recap.numbers
  const met = metCount(recap)
  if (events > 0) {
    const parts = [counted(events, EVENTS), counted(activities, ACTIVITIES)]
    if (met > 0) parts.push(counted(met, PEOPLE))
    return `${parts.slice(0, -1).join(", ")} a ${parts.at(-1)}. Pojď se podívat zpátky.`
  }
  if (recap.organizing) {
    const { organized } = recap.organizing
    return `${organized} ${formOf(organized, ["tvoje akce", "tvoje akce", "tvých akcí"])}. Podívej se, jak to dopadlo.`
  }
  return recap.missed.count > 0
    ? "Tentokrát v klidu. Podívej se, co se dělo kolem."
    : "Tentokrát v klidu. Příště to může být jinak."
}

export const metCount = ({ crew }: Pick<Recap, "crew">): number => crew.friends.length + crew.others

/** The calendar for a screen reader: „Dny s akcí: 3., 10. a 21. listopadu“ */
export function daysSentence(period: string, days: readonly number[]): string {
  const dates = days.map((day) => `${day}.`)
  const list =
    dates.length > 1 ? `${dates.slice(0, -1).join(", ")} a ${dates.at(-1)}` : dates.join("")
  return `Dny s akcí: ${list} ${MONTHS_OF[Number(period.slice(5)) - 1]}`
}

/** What a month without an event says instead: „Přitom se v okolí konalo 12 akcí podle tvého gusta.“ */
export const missedSentence = (count: number): string => {
  if (count === 0) return "Nevadí, stačí jedna akce a příště vyhraješ ty."
  return `Přitom se v okolí ${formOf(count, ["konala", "konaly", "konalo"])} ${counted(count, EVENTS)} podle tvého gusta.`
}

/** How many names one sentence holds. */
const NAMES_SHOWN = 3

/** „Poprvé: lezení, padel, šachy a další.“ */
export const firstTimesSentence = (names: readonly string[]): string =>
  `Poprvé: ${names.slice(0, NAMES_SHOWN).join(", ")}${names.length > NAMES_SHOWN ? " a další" : ""}.`

/** „z 5 akcí“, „ze 4 akcí“; of one „z 1 akce“ */
export const ofEvents = (total: number): string =>
  `${zOrZe(total)} ${total} ${total === 1 ? "akce" : "akcí"}`

/** Under „3× Florbal“: „3 z 5 akcí.“ */
export const topActivitySentence = (count: number, total: number): string => {
  if (total === 1) return "Jedna akce, a už je o čem vyprávět."
  return count === total ? "Nic jiného to tentokrát nebylo." : `${count} ${ofEvents(total)}.`
}

/** „Nejvíc akcí má březen.“, with a tie all of them; with too many of them none stands out. */
export function busiestMonths(byMonth: readonly number[]): string {
  const most = Math.max(...byMonth)
  const names = MONTH_NAMES.filter((_, month) => byMonth[month] === most)
  if (names.length > NAMES_SHOWN) return `Nejvíc za měsíc: ${counted(most, EVENTS)}.`
  const last = names.at(-1)
  const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} a ${last}` : last
  return `Nejvíc akcí ${names.length > 1 ? "mají" : "má"} ${list}.`
}

/** Over the main activity: nothing was the most frequent where others were there as often. */
export function activityKicker(activities: readonly RecapActivityCount[]): string {
  const [top, second] = activities
  if (!top || !second) return "Tvoje aktivita"
  if (top.count > second.count) return "Nejčastěji"
  return top.count === 1 ? "Pokaždé něco jiného" : "Mezi nejčastějšími"
}

/** „O 2 akce víc než měsíc předtím.“ */
export function comparisonSentence(
  { kind, numbers }: { kind: Recap["kind"]; numbers: RecapNumbers },
  previous: RecapNumbers,
): string {
  const difference = numbers.events - previous.events
  const before = kind === "year" ? "rok předtím" : "měsíc předtím"
  if (difference === 0) return `Stejně akcí jako ${before}.`
  return `O ${counted(Math.abs(difference), ["akci", "akce", "akcí"])} ${difference > 0 ? "víc" : "míň"} než ${before}.`
}

const posterFormat = new Intl.DateTimeFormat("cs-CZ", {
  timeZone: PRAGUE_TZ,
  weekday: "long",
  day: "numeric",
  month: "long",
})

/** „čtvrtek“, „7.“, „ledna“: the day as a poster. */
export function tipDayParts({ startsAt }: Pick<RecapTip, "startsAt">) {
  const parts = posterFormat.formatToParts(startsAt)
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? ""
  return { weekday: get("weekday"), day: `${get("day")}.`, month: get("month") }
}

/** „12. 11.“ */
export const tipDay = ({ startsAt }: Pick<RecapTip, "startsAt">): string =>
  dayFormat.format(startsAt)

/** „čt 12. 11. 18:00 · Praha 8 · 2 km od tebe“ */
export function tipLine({ startsAt, localityName, distanceKm }: RecapTip): string {
  const place = distanceKm === null ? null : distanceKm < 1 ? "do 1 km" : `${distanceKm} km od tebe`
  return [startFormat.format(startsAt), localityName, place].filter(Boolean).join(" · ")
}

/** Why this one: „Petr jde“, „Petr a Jana jdou“, else what it still needs. */
export function nextReason({
  friends,
  missingToMin,
}: Pick<RecapNext, "friends" | "missingToMin">): string | null {
  const [first, second, ...rest] = friends.map(({ nickname }) => nickname)
  if (first && !second) return `${first} jde`
  if (first && rest.length > 0) return `${first}, ${second} a další jdou`
  if (first) return `${first} a ${second} jdou`
  return missingToMin > 0 ? `Do minima chybí ${missingToMin}` : null
}

/** What Najdi parťáka is, without a count: the recap has no true one of the people nearby. */
const PARTNERS_SENTENCE = "V Najdi parťáka potkáš lidi z okolí, které baví to samé."

/** What I went to most, by my own count: the card starts from it. */
type BuddyActivity = { activity: { name: string }; count: number }

/** „Běh · 3× za listopad“, „… za rok 2026“; the count and the period stay on one line. */
export const buddyKicker = (period: string, mine: BuddyActivity | null): string | undefined =>
  mine
    ? `${mine.activity.name} · ${mine.count}×\u00a0za\u00a0${periodInSentence(period).replace(" ", "\u00a0")}`
    : undefined

/** After a period at home there is nothing to go to again: the reason to go at all. */
export const buddyTitle = (mine: BuddyActivity | null): string =>
  mine ? "S kým\u00a0příště?" : "Ve dvou se jde líp"

/** Where a partner is found; without my own activity, what Najdi parťáka is. */
export const buddyLine = (mine: BuddyActivity | null): string =>
  mine ? "Najdi ve svém okolí lidi, které baví to samé." : PARTNERS_SENTENCE

/** „2 tvoje akce se nenaplnily.“ */
export const unfilledSentence = (count: number): string =>
  `${count} ${formOf(count, ["tvoje akce se nenaplnila", "tvoje akce se nenaplnily", "tvých akcí se nenaplnilo"])}.`

/** Plus's limits as the plans give them. */
export type RecapPlusLimits = {
  partnersPerDay: { free: number; plus: number }
  toppingsPerMonth: number
  promotionsPerMonth: number
  promotionRadiusKm?: number
}

/** The daily limits are numbers of requests, never a promise of new friends. */
export function plusCardLine(limits: RecapPlusLimits | undefined): string {
  if (!limits) return "S Plus můžeš v Najdi parťáka každý den oslovit víc lidí."
  const { free, plus } = limits.partnersPerDay
  return free > 0
    ? `V Najdi parťáka můžeš denně oslovit ${counted(free, PEOPLE_TO_ADD)} zdarma, s Plus až ${plus}.`
    : `V Najdi parťáka můžeš s Plus denně oslovit až ${counted(plus, PEOPLE_TO_ADD)}.`
}

export function peopleMetLine(recap: Pick<Recap, "crew">): string {
  const count = metCount(recap)
  if (count === 0) return ""
  return `Na akcích se s tebou ${unitOf(count, ["potkal", "potkali", "potkalo"])} ${counted(count, PEOPLE)}.`
}

export function toppingLine(recap: Recap, limits?: RecapPlusLimits): string {
  const unfilled = recap.organizing?.toppable ?? 0
  const lead = unfilled > 0 ? unfilledSentence(unfilled) : "Pořádáš veřejnou akci?"
  const times = limits ? ` až ${limits.toppingsPerMonth}×` : ""
  return `${lead} S Plus můžeš${times} měsíčně posunout svou akci mezi první v okolí.`
}

export function promotionLine(limits?: RecapPlusLimits): string {
  const where = limits?.promotionRadiusKm ? `do ${limits.promotionRadiusKm} km` : "v okolí"
  const times = limits ? ` ${limits.promotionsPerMonth}×` : ""
  return `S Plus můžeš${times} měsíčně upozornit na svou veřejnou akci lidi ${where}, kteří mají tuhle aktivitu v zájmech.`
}
