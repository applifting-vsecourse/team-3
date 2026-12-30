import { describe, expect, it } from "vitest"

import { startVisibility } from "./startVisibility"

const unlimited = {
  isLocked: false,
  starterLeft: null,
  isRecruitingPaused: false,
  copied: undefined,
}

describe("startVisibility", () => {
  it("no limit (Plus, the paid plan off): the copy's, members-only while recruiting is paused", () => {
    expect(startVisibility(unlimited)).toBeUndefined()
    expect(startVisibility({ ...unlimited, copied: "members" })).toBe("members")
    expect(startVisibility({ ...unlimited, isRecruitingPaused: true, copied: "public" })).toBe(
      "members",
    )
  })

  it("free ones left: public also while recruiting is paused, a members-only copy stays", () => {
    const starter = { ...unlimited, starterLeft: 2, isRecruitingPaused: true }
    expect(startVisibility(starter)).toBe("public")
    expect(startVisibility({ ...starter, copied: "members" })).toBe("members")
  })

  it("none left: always public, a copy too", () => {
    expect(
      startVisibility({
        isLocked: true,
        starterLeft: null,
        isRecruitingPaused: true,
        copied: "members",
      }),
    ).toBe("public")
  })
})
