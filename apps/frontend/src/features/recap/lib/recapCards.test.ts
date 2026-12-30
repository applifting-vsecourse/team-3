import { describe, expect, it } from "vitest"

import { aCouchRecap, aRecap } from "./aRecap"
import { recapCards, recapPlusOffer } from "./recapCards"

describe("recapCards", () => {
  it("tells the whole month of whoever was somewhere", () => {
    expect(recapCards(aRecap(), { isPlusSold: true })).toEqual([
      "intro",
      "persona",
      "numbers",
      "activity",
      "crew",
      "place",
      "next",
      "share",
      "plus",
    ])
  })

  it("leaves out the numbers of a month at home and offers no Plus", () => {
    expect(recapCards(aCouchRecap(), { isPlusSold: true })).toEqual([
      "intro",
      "persona",
      "next",
      "share",
    ])
  })

  it("welcomes a newcomer with tips only", () => {
    const recap = aCouchRecap({ isNewcomer: true })
    expect(recapCards(recap, { isPlusSold: true })).toEqual(["welcome", "next"])
  })

  it("shows the year month by month", () => {
    const recap = aRecap({ kind: "year", byMonth: Array<number>(12).fill(1), plan: "plus" })
    expect(recapCards(recap, { isPlusSold: true })).toContain("year")
  })

  it("says nothing about Plus while it isn't sold", () => {
    expect(recapCards(aRecap(), { isPlusSold: false })).not.toContain("plus")
  })
})

describe("recapPlusOffer", () => {
  const organizing = { organized: 3, held: 1, people: 6, unfilled: 2 }

  it("starts from the events that didn't fill", () => {
    expect(recapPlusOffer(aRecap({ organizing }))).toMatchObject({
      context: "topping",
      title: "2 tvoje akce se nenaplnily.",
    })
  })

  it("offers the comparison to whoever was somewhere", () => {
    expect(recapPlusOffer(aRecap())).toMatchObject({ context: "recap" })
  })

  it("offers nothing to whoever has Plus", () => {
    expect(recapPlusOffer(aRecap({ organizing, plan: "plus" }))).toBeNull()
  })
})
