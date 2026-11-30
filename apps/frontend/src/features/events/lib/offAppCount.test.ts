import { describe, expect, it } from "vitest"

import { offAppPlacesLeftHint, offAppRoom } from "@/features/events/lib/offAppCount"

describe("offAppRoom (#556)", () => {
  it("the maximum less the approved; null without a maximum", () => {
    expect(offAppRoom("10", 3)).toBe(7)
    expect(offAppRoom("3", 3)).toBe(0)
    // a maximum below the approved is the maximum's error, not a negative room
    expect(offAppRoom("2", 3)).toBe(0)
    expect(offAppRoom("", 3)).toBeNull()
    expect(offAppRoom("abc", 3)).toBeNull()
  })
})

describe("offAppPlacesLeftHint (#556)", () => {
  it.each([
    ["10", "", 3, "Pro přihlášky z aplikace zbývá 7 míst."],
    ["10", "4", 3, "Pro přihlášky z aplikace zbývají 3 místa."],
    ["10", "6", 3, "Pro přihlášky z aplikace zbývá 1 místo."],
    ["10", "7", 3, "Pro přihlášky z aplikace nezbývá žádné místo."],
  ])("max %s, %s off the app, %i approved: „%s“", (max, offApp, approved, hint) => {
    expect(offAppPlacesLeftHint(max, offApp, approved)).toBe(hint)
  })

  it("nothing without a maximum, or while the numbers don't fit (the error says it)", () => {
    expect(offAppPlacesLeftHint("", "5", 3)).toBeNull()
    expect(offAppPlacesLeftHint("10", "8", 3)).toBeNull()
    expect(offAppPlacesLeftHint("10", "-1", 3)).toBeNull()
    expect(offAppPlacesLeftHint("10", "1.5", 3)).toBeNull()
  })
})
