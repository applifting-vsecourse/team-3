import { describe, expect, it } from "vitest"

import type { Placement } from "@/features/premium/api/premiumSchemas"

import { placementCount, placementStatus } from "./placementCopy"

const now = new Date("2026-10-23T10:00:00.000Z")

const aPlacement = (overrides: Partial<Placement> = {}): Placement => ({
  id: "t1",
  kind: "topping",
  event: { id: "e1", title: "Večerní běh", imageKey: null, activity: { slug: "beh" } },
  startsAt: new Date("2026-10-22T10:00:00.000Z"),
  endsAt: new Date("2026-10-25T10:00:00.000Z"),
  isRunning: true,
  isRefunded: false,
  newPeople: 0,
  pendingCount: 0,
  missingToMin: 0,
  canMakeVisible: false,
  ...overrides,
})
const ended = {
  startsAt: new Date("2026-10-09T10:00:00.000Z"),
  endsAt: new Date("2026-10-12T10:00:00.000Z"),
  isRunning: false,
}

describe("placementStatus", () => {
  it("running: until which day", () => {
    expect(placementStatus(aPlacement(), now)).toBe("Topováno do ne 25. 10.")
    expect(placementStatus(aPlacement({ kind: "promotion" }), now)).toBe("Promováno do ne 25. 10.")
  })

  it("over: from when to when", () => {
    expect(placementStatus(aPlacement(ended), now)).toBe("Topováno 9.–12. 10.")
  })

  it("over and the event still short of people: says so instead of the dates", () => {
    const offered = { ...ended, canMakeVisible: true, missingToMin: 1 }
    expect(placementStatus(aPlacement(offered), now)).toBe("Topování skončilo, chybí 1 do minima")
    expect(placementStatus(aPlacement({ ...offered, kind: "promotion" }), now)).toBe(
      "Promování skončilo, chybí 1 do minima",
    )
  })

  it("a cancelled event: whether it came back", () => {
    const refunded = { ...ended, isRefunded: true }
    expect(placementStatus(aPlacement(refunded), now)).toBe(
      "Akce je zrušená, topování se ti vrátilo",
    )
    expect(placementStatus(aPlacement({ ...refunded, kind: "promotion" }), now)).toBe(
      "Akce je zrušená, promování se ti vrátilo",
    )
    const cutShort = aPlacement({ ...ended, kind: "promotion", isCutShort: true })
    expect(placementStatus(cutShort, now)).toBe("Akce je zrušená, promování se nevrátilo")
  })
})

describe("placementCount", () => {
  it.each([
    [1, "+1", "nový člověk"],
    [3, "+3", "noví lidé"],
    [5, "+5", "nových lidí"],
    [0, "0", "nových lidí"],
  ])("%i joined: %s %s", (newPeople, figure, label) => {
    expect(placementCount({ newPeople, pendingCount: 0 })).toEqual({ figure, label })
  })

  it("never says they came because of it", () => {
    const { label } = placementCount({ newPeople: 3, pendingCount: 0 })
    expect(label).not.toMatch(/díky|kvůli|přivedl/)
  })

  it.each([
    [1, "žádost čeká"],
    [2, "žádosti čekají"],
    [5, "žádostí čeká"],
  ])("nobody new but %i waiting: %s", (pendingCount, label) => {
    expect(placementCount({ newPeople: 0, pendingCount })).toEqual({
      figure: String(pendingCount),
      label,
    })
  })

  it("someone new wins over the requests", () => {
    expect(placementCount({ newPeople: 2, pendingCount: 4 }).figure).toBe("+2")
  })
})
