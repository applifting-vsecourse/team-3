import { describe, expect, it } from "vitest"

import type { Plans, ToppingBalance } from "@/features/premium/api/premiumSchemas"

import {
  creditNote,
  membersOnlyLeftLabel,
  membersOnlyLeftNote,
  topButtonLabel,
  toppingsAvailableSentence,
} from "./starterCopy"

const plans: Plans = {
  prices: { plus: 149, plus_year: 1490, topping: 49, promotion: 99 },
  plusToppingsPerMonth: 3,
  plusPromotionsPerMonth: 1,
  promotionDays: 3,
  promotionRadiusKm: 25,
  promotionAudienceCap: 200,
  toppingDays: 3,
  friendRequestsPerDay: { free: 20, plus: 50 },
  starterToppings: 3,
  starterPromotions: 1,
  starterMembersOnlyEvents: 3,
}
const balance = (fromPlan: number, starter: number, purchased: number): ToppingBalance => ({
  fromPlan,
  starter,
  purchased,
  total: fromPlan + starter + purchased,
  refillsAt: null,
})

describe("creditNote: what the confirmation says about the free ones", () => {
  it("all of them left on Free: how many, and what comes after them", () => {
    expect(creditNote("topping", balance(0, 3, 0), "free", plans)).toBe(
      "Na začátek máš 3 topování zdarma. Až dojdou, další dokoupíš po 49\u00a0Kč, nebo si pořídíš Plus.",
    )
    expect(creditNote("promotion", balance(0, 1, 0), "free", plans)).toBe(
      "Na začátek máš 1 promování zdarma. Další dokoupíš za 99\u00a0Kč, nebo si pořídíš Plus.",
    )
  })

  it("some used: how many are left; with Plus running it isn't offered again", () => {
    expect(creditNote("topping", balance(0, 2, 0), "free", plans)).toMatch(
      /^Zbývají ti 2 topování zdarma\. Až dojdou/,
    )
    expect(creditNote("topping", balance(0, 1, 0), "plus", plans)).toBe(
      "Zbývá ti 1 topování zdarma. Další dokoupíš za 49\u00a0Kč.",
    )
  })

  it("more kinds: which one goes, the plan's before the free ones before the bought ones", () => {
    expect(creditNote("topping", balance(2, 3, 1), "plus", plans)).toBe(
      "Použije se topování z tarifu Plus. Máš 2 z tarifu Plus, 3 zdarma, 1 dokoupené.",
    )
    expect(creditNote("promotion", balance(0, 1, 2), "free", plans)).toBe(
      "Použije se promování zdarma. Máš 1 zdarma, 2 dokoupená.",
    )
  })

  it("only the plan's or only bought ones: nothing to add; without the prices no price", () => {
    expect(creditNote("topping", balance(3, 0, 0), "plus", plans)).toBeNull()
    expect(creditNote("topping", balance(0, 0, 2), "free", plans)).toBeNull()
    expect(creditNote("topping", balance(0, 3, 0), "free", undefined)).toBe(
      "Máš 3 topování zdarma.",
    )
  })
})

describe("offers of topping", () => {
  it.each([
    [balance(0, 3, 0), "Máš 3 topování zdarma.", "Topovat zdarma"],
    [balance(2, 3, 0), "Zbývá 5 topování.", "Topovat akci"],
    [balance(0, 0, 1), "Zbývá 1 topování.", "Topovat akci"],
    [balance(0, 0, 0), "Žádné topování ti nezbývá.", "Topovat za 49\u00a0Kč"],
  ])("%o: „%s“, „%s“", (left, sentence, button) => {
    expect(toppingsAvailableSentence(left)).toBe(sentence)
    expect(topButtonLabel(left, 49)).toBe(button)
  })
})

describe("members-only events left", () => {
  it.each([
    [1, "Zbývá ti poslední akce jen pro členy zdarma."],
    [3, "Zbývají ti 3 akce jen pro členy zdarma."],
    [5, "Zbývá ti 5 akcí jen pro členy zdarma."],
  ])("%i in the form: „%s“", (left, sentence) => {
    expect(membersOnlyLeftNote(left)).toBe(`${sentence} Další pak založíš s tarifem Plus.`)
  })

  it.each([
    [0, "Akce skupiny jen pro členy zdarma už máš založené."],
    [1, "Zbývá 1 akce jen pro členy zdarma."],
    [2, "Zbývají 2 akce jen pro členy zdarma."],
    [5, "Zbývá 5 akcí jen pro členy zdarma."],
  ])("%i in the profile: „%s“", (left, label) => {
    expect(membersOnlyLeftLabel(left)).toBe(label)
  })
})
