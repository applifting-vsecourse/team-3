import { describe, expect, it } from "vitest"

import type { GroupMemberEntry } from "@/features/groups/api/groupSchemas"

import { memberDescription } from "./memberDescription"

const member: GroupMemberEntry = {
  userId: "u-eva",
  nickname: "Eva",
  fullName: null,
  role: "member",
  since: new Date("2026-12-05T10:00:00Z"),
  message: null,
  joinedVia: null,
}

describe("memberDescription", () => {
  it.each([
    [{}, "Člen skupiny"],
    [{ role: "admin" as const }, "Správce skupiny"],
    [{ joinedVia: "link" as const }, "Člen skupiny · přes odkaz"],
    [{ joinedVia: "email" as const }, "Člen skupiny · přes e-mail"],
  ])("%o is „%s“", (patch, expected) => {
    expect(memberDescription({ ...member, ...patch })).toBe(expected)
  })
})
