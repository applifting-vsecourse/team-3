import { PRAGUE_TZ } from "@/lib/time"

import type {
  Recap,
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

const startFormat = new Intl.DateTimeFormat("cs-CZ", {
  timeZone: PRAGUE_TZ,
  weekday: "short",
  day: "numeric",
  month: "numeric",
  hour: "numeric",
  minute: "2-digit",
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

/** „Tvůj listopad v kostce“, „Tvůj rok 2026 v kostce“ */
export const recapTitle = (period: string): string =>
  `Tvůj ${isYearPeriod(period) ? `rok ${period}` : monthOf(period)} v kostce`

type Forms = readonly [one: string, few: string, many: string]

const formOf = (count: number, forms: Forms): string =>
  count === 1 ? forms[0] : count >= 2 && count <= 4 ? forms[1] : forms[2]

/** „1 akce“, „3 akce“, „5 akcí“ */
export const counted = (count: number, forms: Forms): string => `${count} ${formOf(count, forms)}`

export const EVENTS: Forms = ["akce", "akce", "akcí"]
export const HOURS: Forms = ["hodina", "hodiny", "hodin"]
export const ACTIVITIES: Forms = ["aktivita", "aktivity", "aktivit"]
export const PEOPLE: Forms = ["člověk", "lidé", "lidí"]

/** The word under a big number: „hodiny“ under 3. */
export const unitOf = formOf

type PersonaCopy = { name: string; line: string }

const PERSONAS: Record<RecapPersona, PersonaCopy> = {
  organizer: { name: "Pořadatel měsíce", line: "Bez tebe by se nehrálo." },
  couch: { name: "Gaučový šampion", line: "Gauč tentokrát vyhrál 1 : 0." },
  starter: { name: "Rozjezd", line: "Začátek je nejtěžší. Máš ho za sebou." },
  partner: { name: "Věrný parťák", line: "Vy dva jste tým." },
  explorer: { name: "Objevitel", line: "Co tě baví? Všechno." },
  team: { name: "Týmový hráč", line: "Nikdy na vlastní pěst, vždycky v partě." },
  early: { name: "Ranní ptáče", line: "Než ostatní dopijí kafe, máš odehráno." },
  night: { name: "Noční sova", line: "Tvůj den začíná, když ostatní zhasínají." },
  weekend: { name: "Víkendový válečník", line: "Pondělí až pátek nabíjíš." },
  regular: { name: "Stálice", line: "S tebou se dá počítat." },
}

export const personaCopy = ({ persona, kind }: Pick<Recap, "persona" | "kind">): PersonaCopy =>
  persona === "organizer" && kind === "year"
    ? { ...PERSONAS.organizer, name: "Pořadatel roku" }
    : PERSONAS[persona]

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

/** Under „Florbal ×3“: „3 z 5 akcí.“ */
export const topActivitySentence = (count: number, total: number): string =>
  count === total ? "Nic jiného to tentokrát nebylo." : `${count} z ${total} akcí.`

/** „Nejvíc akcí má březen.“, with a tie all of them; with too many of them none stands out. */
export function busiestMonths(byMonth: readonly number[]): string {
  const most = Math.max(...byMonth)
  const names = MONTH_NAMES.filter((_, month) => byMonth[month] === most)
  if (names.length > NAMES_SHOWN) return `Nejvíc za měsíc: ${counted(most, EVENTS)}.`
  const last = names.at(-1)
  const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} a ${last}` : last
  return `Nejvíc akcí ${names.length > 1 ? "mají" : "má"} ${list}.`
}

/** Plus: „O 2 akce víc než měsíc předtím.“ */
export function comparisonSentence(
  { kind, numbers }: { kind: Recap["kind"]; numbers: RecapNumbers },
  previous: RecapNumbers,
): string {
  const difference = numbers.events - previous.events
  const before = kind === "year" ? "rok předtím" : "měsíc předtím"
  if (difference === 0) return `Stejně akcí jako ${before}.`
  return `O ${counted(Math.abs(difference), ["akci", "akce", "akcí"])} ${difference > 0 ? "víc" : "míň"} než ${before}.`
}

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

/** „2 tvoje akce se nenaplnily.“ */
export const unfilledSentence = (count: number): string =>
  `${count} ${formOf(count, ["tvoje akce se nenaplnila", "tvoje akce se nenaplnily", "tvých akcí se nenaplnilo"])}.`
