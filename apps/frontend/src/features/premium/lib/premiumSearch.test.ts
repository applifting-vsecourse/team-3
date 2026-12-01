import { describe, expect, it } from "vitest"

import { eventDetailSearchSchema, toppingSignInFrom } from "./premiumSearch"

describe("toppingSignInFrom (review #567)", () => {
  const visitor = { eventId: "e 1", topovat: 1 as const, viewerId: null, isEnabled: true }

  it("a visitor from the e-mail signs in and comes back to the detail with the dialog asked for", () => {
    expect(toppingSignInFrom(visitor)).toBe("/akce/e%201?topovat=1")
  })

  it.each([
    ["the session is still loading", { viewerId: undefined }],
    ["someone is signed in", { viewerId: "org" }],
    ["the link has no ?topovat=1", { topovat: undefined }],
    ["the paid plan is off", { isEnabled: false }],
  ])("not when %s", (_, change) => {
    expect(toppingSignInFrom({ ...visitor, ...change })).toBeUndefined()
  })

  it("?propagovat=1 (#104) the same way: back to the dialog's promotion tab", () => {
    expect(toppingSignInFrom({ ...visitor, topovat: undefined, propagovat: 1 })).toBe(
      "/akce/e%201?propagovat=1",
    )
    expect(
      toppingSignInFrom({ ...visitor, topovat: undefined, propagovat: 1, viewerId: "org" }),
    ).toBeUndefined()
    expect(
      toppingSignInFrom({ ...visitor, topovat: undefined, propagovat: 1, isEnabled: false }),
    ).toBeUndefined()
  })

  it("reads ?topovat=1 from the URL as the router parses it", () => {
    expect(eventDetailSearchSchema.parse({ topovat: 1 }).topovat).toBe(1)
    expect(eventDetailSearchSchema.parse({ topovat: "ano" }).topovat).toBeUndefined()
  })
})
