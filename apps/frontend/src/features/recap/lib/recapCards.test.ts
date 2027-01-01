import { describe, expect, it } from "vitest"

import { aCouchRecap, aRecap } from "./aRecap"
import { recapBuddy, recapCards, recapPlusOffer } from "./recapCards"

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
      "buddy",
      "topping",
      "promotion",
      "membersOnly",
      "plus",
      "share",
    ])
  })

  it("leaves out the numbers of a month at home; keeps suggestions and sharing", () => {
    expect(recapCards(aCouchRecap(), { isPlusSold: true })).toEqual([
      "intro",
      "persona",
      "next",
      "buddy",
      "topping",
      "promotion",
      "membersOnly",
      "plus",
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

  it("says nothing about Plus while it isn't sold; sharing comes after buddies", () => {
    expect(recapCards(aRecap(), { isPlusSold: false }).slice(-2)).toEqual(["buddy", "share"])
  })

  it("shows four benefits and a single purchase step before sharing only on Free", () => {
    const organizing = { organized: 3, held: 1, people: 6, unfilled: 2, toppable: 2 }
    for (const recap of [
      aRecap(),
      aCouchRecap(),
      aRecap({ organizing }),
      aCouchRecap({ organizing }),
    ]) {
      const cards = recapCards(recap, { isPlusSold: true })
      expect(cards.filter((card) => card === "plus")).toHaveLength(1)
      expect(cards.slice(-6)).toEqual([
        "buddy",
        "topping",
        "promotion",
        "membersOnly",
        "plus",
        "share",
      ])
      for (const hidden of [
        recapCards({ ...recap, plan: "plus" }, { isPlusSold: true }),
        recapCards(recap, { isPlusSold: false }),
      ]) {
        expect(hidden).toEqual([...cards.slice(0, -5), "share"])
      }
    }
  })

  it("locks nothing by the plan: the year, the comparison and sharing are there on Free", () => {
    const year = aRecap({ kind: "year", byMonth: Array<number>(12).fill(1) })
    const free = recapCards(year, { isPlusSold: true })
    const plus = recapCards({ ...year, plan: "plus" }, { isPlusSold: true })
    expect(free).toEqual([
      ...plus.slice(0, -1),
      "topping",
      "promotion",
      "membersOnly",
      "plus",
      "share",
    ])
    expect(free).toEqual(expect.arrayContaining(["year", "numbers", "share"]))
  })
})

describe("recapBuddy", () => {
  const activity = (id: string) => ({ ...aRecap().activities[0]!.activity, id })

  it("is about what I went to most, by my own count", () => {
    expect(recapBuddy(aRecap())).toMatchObject({ count: 3 })
    const two = aRecap({
      activities: [
        { activity: activity("a"), count: 2 },
        { activity: activity("b"), count: 1 },
      ],
    })
    expect(recapBuddy(two)).toMatchObject({ activity: { id: "a" }, count: 2 })
  })

  it("has no activity after a period at home", () => {
    expect(recapBuddy(aCouchRecap())).toBeNull()
  })
})

describe("recapPlusOffer", () => {
  const organizing = { organized: 3, held: 1, people: 6, unfilled: 2, toppable: 0 }

  it("leads with topping for whoever organizes, with Najdi parťáka for everyone else", () => {
    expect(recapPlusOffer(aRecap({ organizing }))).toEqual({ context: "topping" })
    expect(recapPlusOffer(aRecap())).toEqual({ context: "partners" })
    expect(recapPlusOffer(aCouchRecap())).toEqual({ context: "partners" })
  })

  it("offers nothing to whoever has Plus", () => {
    expect(recapPlusOffer(aRecap({ organizing, plan: "plus" }))).toBeNull()
  })
})
