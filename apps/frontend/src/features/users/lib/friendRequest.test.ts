import { describe, expect, it } from "vitest"

import {
  acceptingMeans,
  commonNumbers,
  organizedEventsLabel,
  sharedInterests,
  shownInterests,
} from "./friendRequest"

const interest = (id: string) => ({ id, name: id })
const common = (mutualFriendsCount: number | null, sharedEventsCount: number | null) => ({
  mutualFriendsCount,
  sharedEventsCount,
})

describe("the friendship request's card", () => {
  it("shares what both of us picked, in the order of their profile", () => {
    expect(
      sharedInterests(
        [interest("běh"), interest("šachy"), interest("volejbal")],
        [{ id: "volejbal" }, { id: "kolo" }, { id: "běh" }],
      ),
    ).toEqual([interest("běh"), interest("volejbal")])
  })

  it.each([
    [3, 3, 0],
    [4, 3, 1],
    [7, 3, 4],
  ])("of %i shared interests names %i and counts %i more", (count, shown, more) => {
    const shared = Array.from({ length: count }, (_, index) => interest(`i${index}`))
    expect(shownInterests(shared).shown).toHaveLength(shown)
    expect(shownInterests(shared).moreCount).toBe(more)
  })

  it("friends count from two, events and interests from one", () => {
    expect(commonNumbers(common(2, 1), 1)).toEqual([
      { count: 2, label: "společní přátelé" },
      { count: 1, label: "společná akce" },
      { count: 1, label: "společný zájem" },
    ])
    // the API never sends one friend; the card wouldn't show them either
    expect(commonNumbers(common(1, 3), 5)).toEqual([
      { count: 3, label: "společné akce" },
      { count: 5, label: "společných zájmů" },
    ])
    expect(commonNumbers(common(null, null), 0)).toEqual([])
  })

  it.each([
    [0, null],
    [1, "1 pořádaná akce"],
    [3, "3 pořádané akce"],
    [5, "5 pořádaných akcí"],
  ])("%i organized events: %s", (count, label) => {
    expect(organizedEventsLabel(count)).toBe(label)
  })

  it("says whose full name will be seen: both, or only the viewer's when they see the other one", () => {
    expect(acceptingMeans(false)).toBe(
      "Když přijmeš, uvidíte navzájem svoje celé jméno a na jaké akce se chystáte.",
    )
    expect(acceptingMeans(true)).toBe(
      "Když přijmeš, uvidí i tvoje celé jméno a oba uvidíte, na jaké akce se chystáte.",
    )
  })
})
