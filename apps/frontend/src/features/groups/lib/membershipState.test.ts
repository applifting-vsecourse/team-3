import { describe, expect, it } from "vitest"

import { membershipState } from "./membershipState"

const open = { status: "active", type: "public", viewerMembership: null } as const
const signedIn = { isSignedIn: true, hasUsableInvite: false }
const as = (role: "admin" | "member", status: "active" | "pending" | "blocked") => ({
  viewerMembership: { role, status },
})

describe("membershipState", () => {
  it.each([
    ["a public group: joins", {}, signedIn, "join"],
    ["a closed one: asks", { type: "closed" }, signedIn, "request"],
    ["a visitor", {}, { isSignedIn: false, hasUsableInvite: false }, "visitor"],
    ["a member", as("member", "active"), signedIn, "member"],
    ["an admin", as("admin", "active"), signedIn, "admin"],
    ["a waiting request", as("member", "pending"), signedIn, "pending"],
    ["blocked", as("member", "blocked"), signedIn, "blocked"],
    [
      "deactivated, whoever looks",
      { status: "inactive", ...as("admin", "active") },
      signedIn,
      "inactive",
    ],
    ["paused, a non-member", { recruitingPaused: true }, signedIn, "paused"],
    [
      "paused, the request still waits",
      { recruitingPaused: true, ...as("member", "pending") },
      signedIn,
      "pending",
    ],
  ] as const)("%s", (_, overrides, viewer, expected) => {
    expect(membershipState({ ...open, ...overrides }, viewer)).toBe(expected)
  })

  it.each([
    ["a waiting request", as("member", "pending"), "invited"],
    ["a group that paused recruiting", { recruitingPaused: true }, "invited"],
    ["a block", as("member", "blocked"), "blocked"],
    ["a member", as("member", "active"), "member"],
  ] as const)("an admin's invite against %s", (_, overrides, expected) => {
    expect(
      membershipState({ ...open, ...overrides }, { isSignedIn: true, hasUsableInvite: true }),
    ).toBe(expected)
  })
})
