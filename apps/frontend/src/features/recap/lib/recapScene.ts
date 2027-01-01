import type { Recap, RecapActivity } from "@/features/recap/api/recapSchemas"

import type { RecapCardId } from "./recapCards"

/**
 * What a card stands on: the band's green or its lighter shade, the page's cream or the quiet
 * green. Lime only where the card is about „ty“: the persona and the welcome.
 */
export type RecapGround = "dark" | "calm" | "lime" | "light" | "soft"

/** The chapters differ at a glance: whichever cards are left out, no two neighbours are alike. */
const GROUNDS: Record<RecapCardId, RecapGround> = {
  welcome: "lime",
  intro: "dark",
  persona: "lime",
  numbers: "light",
  year: "soft",
  activity: "dark",
  crew: "soft",
  place: "light",
  missed: "soft",
  organizing: "calm",
  next: "dark",
  share: "soft",
  buddy: "light",
  topping: "dark",
  promotion: "light",
  membersOnly: "soft",
  plus: "calm",
}

export type RecapScene = {
  ground: RecapGround
  /** The activity whose photo fills the card; null for a dark card that draws its own picture. */
  photo?: RecapActivity | null
}

/** The cover has the least frequent of mine: the main one gets its own card, the persona the rest. */
export function introActivity(recap: Recap): RecapActivity | null {
  const mine = recap.activities.at(-1)?.activity
  return mine ?? recap.missed.events[0]?.activity ?? recap.next[0]?.activity ?? null
}

/** Each activity once, without the one whose photo the card before or after shows. */
export function otherActivities(
  activities: readonly RecapActivity[],
  shown: RecapActivity | null | undefined,
): RecapActivity[] {
  const byId = new Map(activities.map((activity) => [activity.id, activity]))
  if (shown) byId.delete(shown.id)
  return [...byId.values()]
}

/** The photo tells the truth: what I did, else what went on near me, else where I can go. */
function photoOf(card: RecapCardId, recap: Recap): RecapActivity | null | undefined {
  if (card === "intro") return introActivity(recap)
  if (card === "activity") return recap.activities[0]?.activity
  if (card !== "next") return undefined
  if (recap.isNewcomer) return recap.next[0]?.activity ?? null
  // The event may be several cards away from the same photo. Prefer its actual date
  // to a repeat of the main activity, cover or any of the missed events.
  const shown = new Set([
    recap.activities[0]?.activity.slug,
    introActivity(recap)?.slug,
    ...recap.missed.events.map(({ activity }) => activity.slug),
  ])
  const [first] = recap.next
  // with nothing to join, something of mine to start again
  const candidates = first ? [first.activity] : recap.activities.map(({ activity }) => activity)
  // the same photo twice in a row looks like a mistake: the card draws the day instead
  return candidates.find(({ slug }) => !shown.has(slug)) ?? null
}

export const recapScene = (card: RecapCardId, recap: Recap): RecapScene => ({
  ground: GROUNDS[card],
  photo: photoOf(card, recap),
})
