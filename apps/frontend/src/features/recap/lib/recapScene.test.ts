import { describe, expect, it } from "vitest"

import { aCouchRecap, aRecap } from "./aRecap"
import { recapCards } from "./recapCards"
import { introActivity, recapScene } from "./recapScene"

const [tip] = aRecap().next
const florbal = tip!.activity
const lezeni = { ...florbal, id: "a2", slug: "lezeni", name: "Lezení" }
const missed = (activity = lezeni) => ({ count: 1, events: [{ ...tip!, activity, people: 6 }] })
const organizing = { organized: 1, held: 0, people: 0, unfilled: 1, toppable: 1 }

describe("recapScene", () => {
  it.each([
    ["everything", aRecap({ missed: missed(), organizing })],
    ["nothing missed", aRecap({ organizing })],
    ["nobody met", aRecap({ crew: { friends: [], others: 0, newPeople: 0 }, missed: missed() })],
    ["a year", aRecap({ kind: "year", period: "2026", byMonth: Array<number>(12).fill(1) })],
    ["at home", aCouchRecap({ missed: missed() })],
    ["only organized", aCouchRecap({ persona: "starter", organizing })],
    ["a newcomer", aCouchRecap({ isNewcomer: true })],
  ])("never puts two cards on the same ground next to each other: %s", (_, recap) => {
    const grounds = recapCards(recap, { isPlusSold: true }).map(
      (card) => recapScene(card, recap).ground,
    )
    grounds.slice(1).forEach((ground, index) => expect(ground).not.toBe(grounds[index]))
  })

  it("opens with another photo than the main activity's", () => {
    const recap = aRecap({
      activities: [
        { activity: florbal, count: 2 },
        { activity: lezeni, count: 1 },
      ],
    })
    expect(introActivity(recap)).toEqual(lezeni)
    expect(recapScene("activity", recap).photo).toEqual(florbal)
  })

  it("avoids a repeated activity even with several intervening cards", () => {
    expect(recapScene("next", aRecap({ missed: missed() })).photo).toBeNull()
    const next = [{ ...tip!, activity: lezeni }]
    expect(recapScene("next", aRecap({ next, missed: missed() })).photo).toBeNull()
    expect(recapScene("next", aRecap({ next })).photo).toEqual(lezeni)
    expect(recapScene("next", aCouchRecap({ isNewcomer: true })).photo).toEqual(florbal)
  })

  it("has no photo to invent where nothing happened", () => {
    expect(recapScene("intro", aCouchRecap({ next: [] })).photo).toBeNull()
  })
})
