import { describe, expect, it } from "vitest"

import { spentInviteGroupIdOf } from "@/features/groups/api/groupInviteSchemas"
import {
  groupInvitePath,
  inviteValidUntil,
  isInviteInvalidAtOnce,
} from "@/features/groups/lib/groupInvite"

describe("group invite (#352, #742)", () => {
  it("builds the invite's page", () => {
    expect(groupInvitePath("q3Zr1hXkE0bLw9yT2vNcAa")).toBe(
      "/pozvanka-do-skupiny/q3Zr1hXkE0bLw9yT2vNcAa",
    )
  })

  it("says until when it is valid, in Prague time", () => {
    expect(inviteValidUntil(new Date("2026-12-18T13:30:00.000Z"))).toBe("Platí do 18. 12. v 14:30")
    // 23:30 UTC is already the next day in Prague
    expect(inviteValidUntil(new Date("2026-12-19T23:30:00.000Z"))).toBe("Platí do 20. 12. v 00:30")
  })

  it("reads the group of a used-up invite from the 404, if the API named it", () => {
    expect(spentInviteGroupIdOf({ code: "GROUP_INVITE_NOT_FOUND", groupId: "g1" })).toBe("g1")
    expect(spentInviteGroupIdOf({ code: "GROUP_INVITE_NOT_FOUND" })).toBeNull()
    expect(spentInviteGroupIdOf(undefined)).toBeNull()
  })
})

describe("a code that leads nowhere any more (QA-A095)", () => {
  const spent = { isUsable: false, groupId: "g1" }

  it("tells a visitor at once", () => {
    expect(isInviteInvalidAtOnce(spent, false)).toBe(true)
  })

  it("signed in, goes on to the accept, which lands a member on their group", () => {
    expect(isInviteInvalidAtOnce(spent, true)).toBe(false)
  })

  it("a lookup that failed or found the invite is not „neplatí“", () => {
    expect(isInviteInvalidAtOnce(undefined, false)).toBe(false)
    expect(isInviteInvalidAtOnce({ isUsable: true }, false)).toBe(false)
  })
})
