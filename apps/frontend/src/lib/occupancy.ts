import { inSentence } from "@/lib/inSentence"

/**
 * How full an event is, in words (#189, Figma 4. 11.). The card, the detail
 * and Moje akce all say it with these, so one number never means two things:
 * „5 z 12“ is always approved participants of the maximum.
 */
export type Occupancy = {
  approvedCount: number
  minParticipants: number
  /** Null: no maximum (PO 26. 11.), the event never fills up. */
  maxParticipants: number | null
  /**
   * The capacity as the API counts it (the backend's `computeCapacity`).
   * The status badge reads the same fields, so the words never disagree
   * with the badge next to them.
   */
  missingToMin: number
  /** Null without a maximum. */
  freeSpots: number | null
  isFull: boolean
}

/** „5 z 12“ — approved participants of the maximum; without a maximum „5 lidí“. */
export const occupancyCount = ({
  approvedCount,
  maxParticipants,
}: Pick<Occupancy, "approvedCount" | "maxParticipants">): string =>
  maxParticipants === null ? peopleLabel(approvedCount) : `${approvedCount} z ${maxParticipants}`

/** „1 člověk“, „3 lidi“, „5 lidí“ — gender-neutral (DESIGN.md › Voice). */
export function peopleLabel(count: number): string {
  if (count === 1) return "1 člověk"
  if (count >= 2 && count <= 4) return `${count} lidi`
  return `${count} lidí`
}

/**
 * „1 volné místo“, „3 volná místa“, „8 volných míst“ — the status badge's form (Figma Capacity
 * bar › Free); „Volná místa“ without a maximum (null).
 */
export function freeSpotsLabel(count: number | null): string {
  if (count === null) return "Volná místa"
  if (count === 1) return "1 volné místo"
  if (count >= 2 && count <= 4) return `${count} volná místa`
  return `${count} volných míst`
}

export type OccupancyState = "missing" | "free" | "full"

/**
 * Below the minimum (not confirmed yet), minimum reached with places left, or
 * full — in the order the status badge checks them, so full wins.
 */
export function occupancyState({ isFull, missingToMin }: Occupancy): OccupancyState {
  if (isFull) return "full"
  return missingToMin > 0 ? "missing" : "free"
}

/** The detail's status line (Capacity bar): „Chybí ještě 2“, „3 volná místa“, „1 volné místo“, „Plno“. */
export function occupancyStatus(occupancy: Occupancy): string {
  switch (occupancyState(occupancy)) {
    case "full":
      return "Plno"
    case "missing":
      return `Chybí ještě ${occupancy.missingToMin}`
    case "free":
      return freeSpotsLabel(occupancy.freeSpots)
  }
}

/**
 * The occupancy next to a badge, always with the minimum (Figma C-01d, C-02d):
 * „5 z 12 · min. 6“, „8 z 8 · min. 6“. A capacity badge beside it already says
 * „Chybí 1“, so the line doesn't repeat it.
 */
export const occupancyBesideBadge = (occupancy: Occupancy): string =>
  `${occupancyCount(occupancy)} · min. ${occupancy.minParticipants}`

/** How many are missing to the minimum, inside a line: „chybí 1“ (C-01, the map's pin). */
export const missingLabel = (missingToMin: number): string => `chybí ${missingToMin}`

/**
 * My place and whether the event happens, two states in one badge (PO-06, #533): „Jdu · chybí 2
 * do minima“ until the minimum is reached, then „Jdu · koná se“ — the rule of the „Koná se“ stamp.
 */
export const goingLabel = (missingToMin: number): string =>
  missingToMin > 0 ? `Jdu · ${missingLabel(missingToMin)} do minima` : "Jdu · koná se"

/** A participant's next step below the minimum (PO-06, #533): „Chybí 2 lidi – pošli odkaz kamarádům.“ */
export const shareNudgeLabel = (missingToMin: number): string =>
  `Chybí ${peopleLabel(missingToMin)} – pošli odkaz kamarádům.`

/**
 * The occupancy in one line where no capacity badge says it (a card in
 * Přihlášen shows „Jdu“): „5 z 12 · min. 3“; below the minimum it starts with
 * how many are missing, „chybí 1 · 5 z 12 · min. 6“.
 */
export function occupancySummary(occupancy: Occupancy): string {
  const line = occupancyBesideBadge(occupancy)
  return occupancyState(occupancy) === "missing"
    ? `${missingLabel(occupancy.missingToMin)} · ${line}`
    : line
}

/**
 * The occupancy at the end of the detail band's line (Figma A-05d, A-05c): „do minima chybí 1“,
 * „6 z 10, minimum je naplněné“, „10 z 10, plno“. Numbers, not words (DESIGN.md › Copy) —
 * Figma's „chybí jeden“ is the sample text.
 */
export function occupancyInBand(occupancy: Occupancy): string {
  switch (occupancyState(occupancy)) {
    case "missing":
      return `do minima ${missingLabel(occupancy.missingToMin)}`
    case "free":
      return `${occupancyCount(occupancy)}, minimum je naplněné`
    case "full":
      return `${occupancyCount(occupancy)}, plno`
  }
}

/**
 * The detail as the API answers a sign-up: this very place reached the minimum when the
 * approved count is now exactly the minimum (DESIGN.md › Máš místo, Figma A-05c).
 */
export const isMinimumReachedByLast = ({
  approvedCount,
  minParticipants,
}: Pick<Occupancy, "approvedCount" | "minParticipants">): boolean =>
  approvedCount === minParticipants

/** „Díky tobě se akce koná – sešlo se 6 lidí, minimum je 6.“, for the place that reached it. */
export function happeningThanks({
  approvedCount,
  minParticipants,
}: Pick<Occupancy, "approvedCount" | "minParticipants">): string {
  if (approvedCount === 1) return "Díky tobě se akce koná."
  const gathered = gatheredLabel(approvedCount)
  return `Díky tobě se akce koná – ${inSentence(gathered)}, minimum je ${minParticipants}.`
}

/** How many came: „Sešlo se 5 lidí“, „Sešli se 3 lidé“, „Sešel se 1 člověk“ (Figma Karta akce/Proběhlá řádek). */
export function gatheredLabel(count: number): string {
  if (count === 1) return "Sešel se 1 člověk"
  if (count >= 2 && count <= 4) return `Sešli se ${count} lidé`
  return `Sešlo se ${count} lidí`
}

/**
 * How a past event that is over ended (#61): it took place, or – below its minimum – it didn't
 * („Nekonalo se“, Figma Status badge). The rule of the detail and of rating (EVENT_NOT_HELD).
 */
export const wasHeld = ({ missingToMin }: Pick<Occupancy, "missingToMin">): boolean =>
  missingToMin === 0

/**
 * A past event that never reached its minimum (review #269): „Nikdo se nepřihlásil“, or how
 * many were missing — „Do minima chyběl 1 člověk“, „chyběli 2 lidé“, „chybělo 5 lidí“.
 */
export function missedMinimumLabel({
  approvedCount,
  missingToMin,
}: Pick<Occupancy, "approvedCount" | "missingToMin">): string {
  if (approvedCount === 0) return "Nikdo se nepřihlásil"
  if (missingToMin === 1) return "Do minima chyběl 1 člověk"
  if (missingToMin >= 2 && missingToMin <= 4) return `Do minima chyběli ${missingToMin} lidé`
  return `Do minima chybělo ${missingToMin} lidí`
}
