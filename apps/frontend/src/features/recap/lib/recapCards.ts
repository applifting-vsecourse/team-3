import type { Recap, RecapActivity } from "@/features/recap/api/recapSchemas"

import { metCount } from "./recapCopy"

export type RecapCardId =
  | "welcome"
  | "intro"
  | "persona"
  | "numbers"
  | "year"
  | "activity"
  | "crew"
  | "place"
  | "missed"
  | "organizing"
  | "next"
  | "share"
  | "buddy"
  | "plus"

/** Which of Plus's sides the last card and its dialog lead with. */
export type RecapPlusOffer = { context: "topping" | "partners" }

/**
 * Plus is offered on the last card, on Free only, and locks nothing: the whole recap is free.
 * An organizer hears about topping first, everyone else about Najdi parťáka.
 */
export function recapPlusOffer(recap: Recap): RecapPlusOffer | null {
  if (recap.plan === "plus") return null
  return { context: recap.organizing !== null ? "topping" : "partners" }
}

/** The activity „S kým příště“ is about: what I went to most; none after a period at home. */
export function recapBuddy(recap: Recap): {
  activity: RecapActivity
  count: number
} | null {
  const first = recap.activities[0]
  return first ? { activity: first.activity, count: first.count } : null
}

/** Which cards this recap has, in order: a card with nothing to say isn't there. */
export function recapCards(
  recap: Recap,
  { isPlusSold }: { isPlusSold: boolean },
): readonly RecapCardId[] {
  if (recap.isNewcomer) return ["welcome", "next"]
  const didGo = recap.numbers.events > 0
  const cards: (RecapCardId | false)[] = [
    "intro",
    "persona",
    didGo && "numbers",
    didGo && recap.byMonth !== null && "year",
    recap.activities.length > 0 && "activity",
    metCount(recap) > 0 && "crew",
    recap.topPlace !== null && "place",
    recap.missed.events.length > 0 && "missed",
    recap.organizing !== null && "organizing",
    "next",
    "share",
    // after the story: who to go with next, for everyone; then, on Free, what Plus adds
    "buddy",
    isPlusSold && recapPlusOffer(recap) !== null && "plus",
  ]
  return cards.filter((card): card is RecapCardId => card !== false)
}
