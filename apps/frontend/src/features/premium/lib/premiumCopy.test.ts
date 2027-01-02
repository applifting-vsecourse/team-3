import { describe, expect, it } from "vitest"

import {
  balanceRefillSentence,
  formatPrice,
  formatToppingEnd,
  plusMonthSentence,
  plusPriceLabel,
  plusYearSavingLabel,
  productFromSearch,
  promotionOfferLabel,
  promotionOfferSentence,
  promotionQuestion,
  promotionsLeftLabel,
  toppingDaysLabel,
  toppingFirstSentence,
  toppingQuestion,
  toppingsDetail,
  toppingsLeftLabel,
} from "./premiumCopy"

const balance = (fromPlan: number, starter: number, purchased: number) => ({
  fromPlan,
  starter,
  purchased,
  total: fromPlan + starter + purchased,
  refillsAt: null,
})

describe("premium copy (#354, #69)", () => {
  it("the dialog's question as the PO wrote it: „Použít 1 ze 3 topování?“", () => {
    expect(toppingQuestion(balance(3, 0, 0))).toBe("Použít 1 ze 3 topování?")
    expect(toppingQuestion(balance(0, 1, 1))).toBe("Použít 1 ze 2 topování?")
    expect(toppingQuestion(balance(3, 2, 0))).toBe("Použít 1 z 5 topování?")
    expect(toppingQuestion(balance(1, 0, 0))).toBe("Použít tvoje poslední topování?")
    expect(toppingQuestion(balance(0, 0, 1))).toBe("Použít tvoje poslední topování?")
    expect(toppingQuestion(balance(0, 1, 0))).toBe("Použít topování zdarma?")
  })

  it("how many are left, in Czech plural forms", () => {
    expect(toppingsLeftLabel(0)).toBe("Žádné topování ti nezbývá")
    expect(toppingsLeftLabel(1)).toBe("Zbývá 1 topování")
    expect(toppingsLeftLabel(3)).toBe("Zbývají 3 topování")
    expect(toppingsLeftLabel(5)).toBe("Zbývá 5 topování")
  })

  it("where they come from", () => {
    expect(toppingsDetail(balance(2, 0, 1))).toBe("2 z tarifu Plus, 1 dokoupené")
    expect(toppingsDetail(balance(2, 3, 1))).toBe("2 z tarifu Plus, 3 zdarma, 1 dokoupené")
    expect(toppingsDetail(balance(0, 0, 2))).toBe("2 dokoupená")
    expect(toppingsDetail(balance(0, 0, 5))).toBe("5 dokoupených")
    expect(toppingsDetail(balance(0, 0, 0))).toBe("")
  })

  it("a refill says it is only the plan's part, and that the free and the bought ones stay", () => {
    const refillsAt = new Date("2026-12-31T23:00:00Z")
    const sentence = (word: "topování" | "promování", of: [number, number, number], to: number) =>
      balanceRefillSentence(word, { ...balance(...of), refillsAt }, to)

    expect(sentence("topování", [3, 0, 1], 3)).toBe(
      "Topování z tarifu Plus se 1. 1. 2027 doplní na 3, ostatní ti zůstanou.",
    )
    expect(sentence("promování", [0, 1, 0], 1)).toBe(
      "Promování z tarifu Plus se 1. 1. 2027 doplní na 1, ostatní ti zůstanou.",
    )
    // nothing else to lose: the short sentence
    expect(sentence("topování", [2, 0, 0], 3)).toBe("Doplní se 1. 1. 2027 na 3.")
    expect(balanceRefillSentence("topování", balance(0, 3, 0), 3)).toBe("")
  })

  it("prices and the end of a topping in Prague time", () => {
    expect(formatPrice(99)).toBe("99 Kč")
    expect(formatToppingEnd(new Date("2026-12-06T17:00:00Z"))).toBe("6. 12. v 18:00")
  })

  it("the URL's Czech product", () => {
    expect(productFromSearch("topovani")).toBe("topping")
    expect(productFromSearch("propagace")).toBe("promotion")
    expect(productFromSearch("plus")).toBe("plus")
    expect(productFromSearch("plus-rocne")).toBe("plus_year")
    expect(productFromSearch("cokoli")).toBe("plus")
  })

  it("how long a topping lasts: 1 den, 2–4 dny, 5 dní (review #567)", () => {
    expect(toppingDaysLabel(1)).toBe("1 den")
    expect(toppingDaysLabel(3)).toBe("3 dny")
    expect(toppingDaysLabel(2)).toBe("2 dny")
    expect(toppingDaysLabel(4)).toBe("4 dny")
    expect(toppingDaysLabel(5)).toBe("5 dní")
  })

  it("where topped events appear first: only in their locality, days from the plans (review #567)", () => {
    expect(toppingFirstSentence(3)).toBe(
      "Akce bude 3 dny mezi prvními v seznamu akcí ve své lokalitě a na úvodní stránce",
    )
    expect(toppingFirstSentence(1)).toBe(
      "Akce bude 1 den mezi prvními v seznamu akcí ve své lokalitě a na úvodní stránce",
    )
    expect(toppingFirstSentence(7)).toMatch(/^Akce bude 7 dní mezi prvními/)
  })

  it("a month of Plus paid early is added after the running one (review #567)", () => {
    expect(plusMonthSentence(null)).toBe("Platí měsíc od zaplacení, sám se neobnoví")
    expect(plusMonthSentence(new Date("2026-12-29T10:00:00Z"))).toBe(
      "Prodlouží Plus o měsíc po 29. 12. 2026, sám se neobnoví",
    )
  })

  it("a year of Plus (#354): a year from paying, or after the running period", () => {
    expect(plusMonthSentence(null, "plus_year")).toBe("Platí rok od zaplacení, sám se neobnoví")
    expect(plusMonthSentence(new Date("2026-12-29T10:00:00Z"), "plus_year")).toBe(
      "Prodlouží Plus o rok po 29. 12. 2026, sám se neobnoví",
    )
  })

  it("what a year saves, from the API's prices", () => {
    const prices = { plus: 149, plus_year: 1490, topping: 49, promotion: 99 }
    expect(plusYearSavingLabel(prices)).toBe("2 měsíce zdarma")
    expect(plusYearSavingLabel({ ...prices, plus_year: 149 * 11 })).toBe("1 měsíc zdarma")
    expect(plusYearSavingLabel({ ...prices, plus_year: 149 * 7 })).toBe("5 měsíců zdarma")
    expect(plusYearSavingLabel({ ...prices, plus_year: 149 * 12 })).toBeNull()
    expect(plusPriceLabel("plus_year", prices)).toBe("1\u00a0490\u00a0Kč ročně")
  })
})

describe("promotion copy (#104)", () => {
  it.each([
    [0, "Žádné promování ti nezbývá"],
    [1, "Zbývá 1 promování"],
    [2, "Zbývají 2 promování"],
    [5, "Zbývá 5 promování"],
  ])("%i: „%s“", (total, label) => {
    expect(promotionsLeftLabel(total)).toBe(label)
  })

  it("the question: the last one by its name, the free one as free", () => {
    expect(promotionQuestion(balance(0, 1, 0))).toBe("Použít promování zdarma?")
    expect(promotionQuestion(balance(1, 0, 0))).toBe("Použít tvoje poslední promování?")
    expect(promotionQuestion(balance(1, 1, 0))).toBe("Použít 1 ze 2 promování?")
  })
})

describe("promotion offer", () => {
  it("uses the radius and activity, and always explains the free alternative", () => {
    expect(promotionOfferSentence(16, "Běh")).toBe(
      "Promování ji ukáže lidem do 16 km, které baví běh. Sdílet odkaz je zdarma.",
    )
  })

  it("shows a price only for a known, empty balance", () => {
    expect(promotionOfferLabel(79, undefined)).toBeNull()
    expect(promotionOfferLabel(79, { fromPlan: 0, total: 0 })).toBe("79\u00a0Kč")
  })

  it.each([
    [{ fromPlan: 1, total: 1 }, "Zbývá ti 1"],
    [{ fromPlan: 0, total: 1 }, "Zbývá ti 1"],
    [{ fromPlan: 0, total: 2 }, "Zbývají ti 2"],
    [{ fromPlan: 0, total: 5 }, "Zbývá ti 5"],
    [{ fromPlan: 0, total: 1, starter: 1 }, "Zbývá ti 1 zdarma"],
    [{ fromPlan: 0, total: 3, starter: 1 }, "Zbývá ti 1 zdarma"],
    [{ fromPlan: 1, total: 2, starter: 1 }, "Zbývají ti 2"],
  ])("labels only the starter promotions as free when next: %j", (balance, label) => {
    expect(promotionOfferLabel(99, balance)).toBe(label)
  })
})
