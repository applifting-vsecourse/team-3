import { describe, expect, it } from "vitest"

import { isPromotionOffered } from "./promotionOffer"

const now = new Date("2026-10-20T10:00:00.000Z")
const event = {
  organizer: { id: "org" },
  status: "published",
  visibility: "public",
  startsAt: new Date("2026-10-23T15:30:00.000Z"),
  missingToMin: 1,
  recommendedUntil: null,
}
const isOffered = (overrides: Partial<typeof event> = {}, viewerId: string | null = "org") =>
  isPromotionOffered({ ...event, ...overrides }, viewerId, { now, isEnabled: true })

describe("isPromotionOffered", () => {
  it("to the organizer of an event short of people", () => {
    expect(isOffered()).toBe(true)
  })

  it.each([
    ["nobody is missing", { missingToMin: 0 }],
    ["members only", { visibility: "members" }],
    ["only through its link", { visibility: "private" }],
    ["cancelled", { status: "cancelled" }],
    ["begun", { startsAt: now }],
  ])("not when %s", (_, overrides) => {
    expect(isOffered(overrides)).toBe(false)
  })

  it("not while a promotion runs", () => {
    const recommendedUntil = new Date("2026-10-22T10:00:00.000Z")
    expect(
      isPromotionOffered({ ...event, recommendedUntil }, "org", { now, isEnabled: true }),
    ).toBe(false)
  })

  it("not to a group's other admin or a visitor, nor with the paid plan off", () => {
    expect(isOffered({}, "admin")).toBe(false)
    expect(isOffered({}, null)).toBe(false)
    expect(isPromotionOffered(event, "org", { now, isEnabled: false })).toBe(false)
  })
})
