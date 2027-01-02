import { describe, expect, it } from "vitest"

import { cancelPromotionNote } from "./cancelPromotionNote"

const recommendedUntil = new Date("2026-10-24T10:00:00.000Z")

describe("cancelPromotionNote", () => {
  it("people were told already: it won't come back", () => {
    expect(cancelPromotionNote({ recommendedUntil, hasPromotionReachedPeople: true })).toBe(
      "Promování se nevrátí, lidem v okolí už jsme o akci řekli.",
    )
  })

  it("a fellow admin of the group, who doesn't see until when it runs, is told too", () => {
    expect(cancelPromotionNote({ recommendedUntil: null, hasPromotionReachedPeople: true })).toBe(
      "Promování se nevrátí, lidem v okolí už jsme o akci řekli.",
    )
  })

  it("nobody told when the page was loaded: the rule, not a promise", () => {
    expect(cancelPromotionNote({ recommendedUntil, hasPromotionReachedPeople: false })).toBe(
      "Promování se ti vrátí, jen když o něm ještě nikdo nedostal upozornění.",
    )
  })

  it("no promotion running: nothing to say", () => {
    expect(
      cancelPromotionNote({ recommendedUntil: null, hasPromotionReachedPeople: false }),
    ).toBeNull()
  })
})
