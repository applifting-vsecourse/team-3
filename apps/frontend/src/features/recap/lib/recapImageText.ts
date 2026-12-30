import type { Recap } from "@/features/recap/api/recapSchemas"

import { metCount } from "./recapCards"
import { ACTIVITIES, EVENTS, HOURS, PEOPLE, periodLabel, personaCopy, unitOf } from "./recapCopy"

export type RecapStat = { value: number; unit: string }

/**
 * The three numbers in the logo's dots: events, hours and activities; without a known length of
 * the events, how many people one met instead. A zero says nothing, so it isn't there.
 */
export function recapStats(recap: Pick<Recap, "numbers" | "crew">): RecapStat[] {
  const { events, hours, activities } = recap.numbers
  const met = metCount(recap)
  return [
    { value: events, unit: unitOf(events, EVENTS) },
    hours === null
      ? { value: met, unit: unitOf(met, PEOPLE) }
      : { value: hours, unit: unitOf(hours, HOURS) },
    { value: activities, unit: unitOf(activities, ACTIVITIES) },
  ].filter(({ value }) => value > 0)
}

export type RecapImageText = {
  period: string
  title: string
  line: string
  stats: RecapStat[]
}

/** What the shared image says. Never a name: it leaves the app, the people in it didn't agree. */
export const recapImageText = (recap: Recap): RecapImageText => {
  const { name, line } = personaCopy(recap)
  return { period: periodLabel(recap.period), title: name, line, stats: recapStats(recap) }
}

/** The same for a screen reader. */
export const recapImageAlt = ({ period, title, line, stats }: RecapImageText): string =>
  `${period}. ${title}. ${line} ${stats.map(({ value, unit }) => `${value} ${unit}`).join(", ")}`.trim()
