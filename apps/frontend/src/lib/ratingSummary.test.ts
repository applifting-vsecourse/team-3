import { describe, expect, it } from "vitest"

import { ratingRolesLabel, ratingSummaryLabel } from "./ratingSummary"

describe("ratingSummaryLabel (DESIGN.md › Copy)", () => {
  it("the average with a decimal comma and its count", () => {
    expect(ratingSummaryLabel({ average: 4.5, count: 6 })).toBe("★ 4,5 (6 hodnocení)")
    expect(ratingSummaryLabel({ average: 5, count: 1 })).toBe("★ 5 (1 hodnocení)")
  })

  it("without ratings it says so, never ★ 0", () => {
    expect(ratingSummaryLabel({ average: null, count: 0 })).toBe("zatím bez hodnocení")
  })
})

describe("ratingRolesLabel (#528)", () => {
  const none = { average: null, count: 0 }

  it("says which role each rating is for", () => {
    expect(ratingRolesLabel({ participant: { average: 5, count: 1 }, organizer: none })).toBe(
      "Jako účastník ★ 5 (1 hodnocení) · Jako organizátor zatím bez hodnocení",
    )
    expect(
      ratingRolesLabel({
        participant: { average: 4.5, count: 2 },
        organizer: { average: 3.5, count: 1 },
      }),
    ).toBe("Jako účastník ★ 4,5 (2 hodnocení) · Jako organizátor ★ 3,5 (1 hodnocení)")
  })

  it("with no rating at all says so once, not once per role", () => {
    expect(ratingRolesLabel({ participant: none, organizer: none })).toBe("Zatím bez hodnocení")
  })
})
