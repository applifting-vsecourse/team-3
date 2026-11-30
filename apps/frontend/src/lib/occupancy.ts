import { inSentence } from "@/lib/inSentence"

/**
 * How full an event is, in words (#189, Figma 4. 11.). The card, the detail
 * and Moje akce all say it with these, so one number never means two things:
 * „5 z 12“ is always the people who go of the maximum – approved in the app
 * and the ones the organizer counts outside it (#556).
 */
export type Occupancy = {
  /** Approved participants in the app: the people on the participant list. */
  approvedCount: number
  /** People going outside the app (#556): no names, but they take places. */
  offAppCount: number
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

type Headcount = Pick<Occupancy, "approvedCount" | "offAppCount">

/** Everyone who goes: approved in the app and outside it (#556), as the backend's `takenPlaces`. */
export const takenCount = ({ approvedCount, offAppCount }: Headcount): number =>
  approvedCount + offAppCount

/** „5 z 12“ — everyone who goes of the maximum; without a maximum „5 lidí“. */
export const occupancyCount = (
  occupancy: Pick<Occupancy, "approvedCount" | "offAppCount" | "maxParticipants">,
): string => {
  const taken = takenCount(occupancy)
  return occupancy.maxParticipants === null
    ? peopleLabel(taken)
    : `${taken} z ${occupancy.maxParticipants}`
}

/**
 * Why the count is more than the names (#556): „z toho 5 mimo aplikaci“ next to a count, null
 * when nobody goes outside the app.
 */
export const offAppShare = (offAppCount: number): string | null =>
  offAppCount > 0 ? `z toho ${offAppCount} mimo aplikaci` : null

/** „+5 mimo aplikaci“ after the names of the participants (#556); null when there are none. */
export const offAppExtra = (offAppCount: number): string | null =>
  offAppCount > 0 ? `+${offAppCount} mimo aplikaci` : null

/**
 * Only people off the app so far (#556), the second half of „Z aplikace zatím nikdo nejde, …“:
 * „mimo aplikaci jde 5 lidí“ (`isPast`: „… bylo 5 lidí“), the verb agreeing with the count;
 * null when there are none.
 */
export function offAppOnlyClause(offAppCount: number, isPast = false): string | null {
  if (offAppCount <= 0) return null
  const isFew = offAppCount >= 2 && offAppCount <= 4
  const verb = isPast
    ? offAppCount === 1
      ? "byl"
      : isFew
        ? "byli"
        : "bylo"
    : isFew
      ? "jdou"
      : "jde"
  return `mimo aplikaci ${verb} ${peopleLabel(offAppCount)}`
}

/** The count with its share off the app (#556): „8 z 12, z toho 5 mimo aplikaci“. */
export const occupancyCountWithShare = (
  occupancy: Pick<Occupancy, "approvedCount" | "offAppCount" | "maxParticipants">,
): string => {
  const share = offAppShare(occupancy.offAppCount)
  return share ? `${occupancyCount(occupancy)}, ${share}` : occupancyCount(occupancy)
}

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
 * „5 z 12 · min. 6“, „8 z 8 · min. 6“; with people off the app (#556)
 * „8 z 12, z toho 5 mimo aplikaci · min. 6“. A capacity badge beside it
 * already says „Chybí 1“, so the line doesn't repeat it.
 */
export const occupancyBesideBadge = (occupancy: Occupancy): string =>
  `${occupancyCountWithShare(occupancy)} · min. ${occupancy.minParticipants}`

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
 * The detail as the API answers a sign-up: this very place reached the minimum when everyone
 * who goes – the people off the app too (#556) – is now exactly the minimum (DESIGN.md › Máš
 * místo, Figma A-05c).
 */
export const isMinimumReachedByLast = (
  occupancy: Pick<Occupancy, "approvedCount" | "offAppCount" | "minParticipants">,
): boolean => takenCount(occupancy) === occupancy.minParticipants

/** „Díky tobě se akce koná – sešlo se 6 lidí, minimum je 6.“, for the place that reached it. */
export function happeningThanks(
  occupancy: Pick<Occupancy, "approvedCount" | "offAppCount" | "minParticipants">,
): string {
  const taken = takenCount(occupancy)
  if (taken === 1) return "Díky tobě se akce koná."
  const gathered = gatheredLabel(taken)
  return `Díky tobě se akce koná – ${inSentence(gathered)}, minimum je ${occupancy.minParticipants}.`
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
export function missedMinimumLabel(
  occupancy: Pick<Occupancy, "approvedCount" | "offAppCount" | "missingToMin">,
): string {
  const { missingToMin } = occupancy
  if (takenCount(occupancy) === 0) return "Nikdo se nepřihlásil"
  if (missingToMin === 1) return "Do minima chyběl 1 člověk"
  if (missingToMin >= 2 && missingToMin <= 4) return `Do minima chyběli ${missingToMin} lidé`
  return `Do minima chybělo ${missingToMin} lidí`
}

/**
 * The places left for people off the app (#556), for the form's hint: „Zbývá 1 místo“,
 * „Zbývají 3 místa“, „Zbývá 5 míst“, „Nezbývá žádné místo“.
 */
export function placesLeftLabel(count: number): string {
  if (count <= 0) return "Nezbývá žádné místo"
  if (count === 1) return "Zbývá 1 místo"
  if (count >= 2 && count <= 4) return `Zbývají ${count} místa`
  return `Zbývá ${count} míst`
}
