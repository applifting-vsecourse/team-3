import { describe, expect, it } from "vitest"

import {
  groupInvitePath,
  inviteUseLine,
  inviteValidUntil,
  maxUsesLabel,
  validDaysLabel,
} from "@/features/groups/lib/groupInvite"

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

  it("names the choices and the count in Czech, without anyone's gender", () => {
    expect(validDaysLabel(1)).toBe("1 den")
    expect(validDaysLabel(14)).toBe("14 dní")
    expect(maxUsesLabel(1)).toBe("Nejvýš 1 člověk")
    expect(maxUsesLabel(25)).toBe("Nejvýš 25 lidí")
    expect(inviteUseLine(0, 1)).toBe("Využito 0 z 1 místa")
    expect(inviteUseLine(3, 10)).toBe("Využito 3 z 10 míst")
  })
})
