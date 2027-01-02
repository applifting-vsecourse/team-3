import { placementEndWeekday, placementRange } from "@/lib/placementDates"

import type { Placement } from "@/features/premium/api/premiumSchemas"

// the words of the event cards' tags
const KINDS = {
  topping: { done: "Topováno", name: "Topování" },
  promotion: { done: "Promováno", name: "Promování" },
} as const

/**
 * A row's line under the event's title: „Topováno do so 24. 10.“ while it runs, „Topováno
 * 9.–12. 10.“ once over, „Topování skončilo, chybí 1 do minima“ where the row offers to make
 * the event visible again, and whether it came back with a cancelled event.
 */
export function placementStatus(placement: Placement, now: Date): string {
  const { done, name } = KINDS[placement.kind]
  if (placement.canMakeVisible) {
    const status = `${name} skončilo, chybí ${placement.missingToMin} do minima`
    const { pendingCount } = placement
    // The action takes the place of the usual count on these rows.
    return pendingCount > 0 ? `${status} · ${pendingCount} ${waitingLabel(pendingCount)}` : status
  }
  if (placement.isRefunded) return `Akce je zrušená, ${name.toLowerCase()} se ti vrátilo`
  if (placement.isCutShort) return `Akce je zrušená, ${name.toLowerCase()} se nevrátilo`
  if (placement.isRunning) return `${done} do ${placementEndWeekday(placement.endsAt)}`
  return `${done} ${placementRange(placement.startsAt, placement.endsAt, now)}`
}

/** A big figure with its words under it. */
export type PlacementCount = { figure: string; label: string }

const newPeopleLabel = (count: number): string => {
  if (count === 1) return "nový člověk"
  return count >= 2 && count <= 4 ? "noví lidé" : "nových lidí"
}

const waitingLabel = (count: number): string => {
  if (count === 1) return "žádost čeká"
  return count >= 2 && count <= 4 ? "žádosti čekají" : "žádostí čeká"
}

/**
 * The one thing on a row's right: how many people joined since it was switched on. It says
 * when, never that they came because of it. With nobody new but requests waiting, those.
 */
export function placementCount({
  newPeople,
  pendingCount,
}: {
  newPeople: number
  pendingCount: number
}): PlacementCount {
  if (newPeople === 0 && pendingCount > 0) {
    return { figure: String(pendingCount), label: waitingLabel(pendingCount) }
  }
  return { figure: newPeople > 0 ? `+${newPeople}` : "0", label: newPeopleLabel(newPeople) }
}
