import { describe, expect, it } from "vitest"

import { startVisibility } from "./startVisibility"

const unlimited = {
  isLocked: false,
  starterLeft: null,
  isPlanUnknown: false,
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

  it("the plan couldn't be read: public, so no free one is used up unasked", () => {
    const unknown = { ...unlimited, isPlanUnknown: true, isRecruitingPaused: true }
    expect(startVisibility(unknown)).toBe("public")
    expect(startVisibility({ ...unknown, copied: "members" })).toBe("members")
  })

  it("none left: always public, a copy too", () => {
    expect(
      startVisibility({
        isLocked: true,
        starterLeft: null,
        isPlanUnknown: false,
        isRecruitingPaused: true,
        copied: "members",
      }),
    ).toBe("public")
  })
})
