import { beforeEach, describe, expect, it } from "vitest"

import { rememberResetFrom, takeResetFrom } from "./resetReturn"

beforeEach(() => localStorage.clear())

describe("the page to come back to after a password reset (QA-A143)", () => {
  it("is kept for the hour the link is valid, and given once", () => {
    rememberResetFrom("/akce/e1", 1_000)

    expect(takeResetFrom(1_000 + 59 * 60_000)).toBe("/akce/e1")
    expect(takeResetFrom(1_000 + 59 * 60_000)).toBeUndefined()
  })

  it("is gone after the hour", () => {
    rememberResetFrom("/akce/e1", 1_000)

    expect(takeResetFrom(1_000 + 61 * 60_000)).toBeUndefined()
  })

  it("asking without one forgets an older one", () => {
    rememberResetFrom("/akce/e1", 1_000)
    rememberResetFrom(undefined, 2_000)

    expect(takeResetFrom(3_000)).toBeUndefined()
  })
})
