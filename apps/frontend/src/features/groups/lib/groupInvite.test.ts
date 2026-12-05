import { describe, expect, it } from "vitest"

import { groupInvitePath, inviteValidUntil } from "@/features/groups/lib/groupInvite"

describe("group invite (#352)", () => {
  it("builds the invite's page", () => {
    expect(groupInvitePath("q3Zr1hXkE0bLw9yT2vNcAa")).toBe(
      "/pozvanka-do-skupiny/q3Zr1hXkE0bLw9yT2vNcAa",
    )
  })

  it("says until which day it is valid, in Prague time", () => {
    expect(inviteValidUntil(new Date("2026-12-19T12:00:00.000Z"))).toBe("Platí do 19. 12.")
    // 23:30 UTC is already the next day in Prague
    expect(inviteValidUntil(new Date("2026-12-19T23:30:00.000Z"))).toBe("Platí do 20. 12.")
  })
})
