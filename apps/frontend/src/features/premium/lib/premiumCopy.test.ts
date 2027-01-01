import { describe, expect, it } from "vitest"

import {
  formatPrice,
  formatToppingEnd,
  plusMonthSentence,
  plusPriceLabel,
  plusYearSavingLabel,
  productFromSearch,
  promotionOfferLabel,
  promotionOfferSentence,
  promotionsLeftLabel,
  toppingDaysLabel,
  toppingFirstSentence,
  toppingQuestion,
  toppingsDetail,
  toppingsLeftLabel,
  zOrZe,
} from "./premiumCopy"

describe("premium copy (#354, #69)", () => {
  it("the dialog's question as the PO wrote it: „Použít 1 ze 3 topování?“", () => {
    expect(toppingQuestion(3)).toBe("Použít 1 ze 3 topování?")
    expect(toppingQuestion(2)).toBe("Použít 1 ze 2 topování?")
    expect(toppingQuestion(5)).toBe("Použít 1 z 5 topování?")
    expect(toppingQuestion(1)).toBe("Použít tvoje poslední topování?")
  })

  it("„z“ or „ze“ by how the number is read", () => {
    expect(
      [2, 3, 4, 5, 6, 7, 8, 12, 13, 16, 17, 20, 30, 41, 60, 100].map((n) => `${zOrZe(n)} ${n}`),
    ).toEqual([
      "ze 2",
      "ze 3",
      "ze 4",
      "z 5",
      "ze 6",
      "ze 7",
      "z 8",
      "z 12",
      "ze 13",
      "ze 16",
      "ze 17",
      "z 20",
      "ze 30",
      "ze 41",
      "ze 60",
      "ze 100",
    ])
  })

  it("how many are left, in Czech plural forms", () => {
    expect(toppingsLeftLabel(0)).toBe("Žádné topování ti nezbývá")
    expect(toppingsLeftLabel(1)).toBe("Zbývá 1 topování")
    expect(toppingsLeftLabel(3)).toBe("Zbývají 3 topování")
    expect(toppingsLeftLabel(5)).toBe("Zbývá 5 topování")
  })

  it("where they come from", () => {
    expect(toppingsDetail({ fromPlan: 2, purchased: 1, total: 3, refillsAt: null })).toBe(
      "2 z tarifu Plus, 1 dokoupené",
    )
    expect(toppingsDetail({ fromPlan: 0, purchased: 2, total: 2, refillsAt: null })).toBe(
      "2 dokoupená",
    )
    expect(toppingsDetail({ fromPlan: 0, purchased: 5, total: 5, refillsAt: null })).toBe(
      "5 dokoupených",
    )
    expect(toppingsDetail({ fromPlan: 0, purchased: 0, total: 0, refillsAt: null })).toBe("")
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

  it("where a topped event is first: only in its locality, days from the plans (review #567)", () => {
    expect(toppingFirstSentence(3)).toBe(
      "Akce bude 3 dny první v seznamu akcí ve své lokalitě a na úvodní stránce",
    )
    expect(toppingFirstSentence(1)).toBe(
      "Akce bude 1 den první v seznamu akcí ve své lokalitě a na úvodní stránce",
    )
    expect(toppingFirstSentence(7)).toMatch(/^Akce bude 7 dní první/)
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
    const prices = { plus: 99, plus_year: 990, topping: 49, promotion: 99 }
    expect(plusYearSavingLabel(prices)).toBe("2 měsíce zdarma")
    expect(plusYearSavingLabel({ ...prices, plus_year: 99 * 11 })).toBe("1 měsíc zdarma")
    expect(plusYearSavingLabel({ ...prices, plus_year: 99 * 7 })).toBe("5 měsíců zdarma")
    expect(plusYearSavingLabel({ ...prices, plus_year: 99 * 12 })).toBeNull()
    expect(plusPriceLabel("plus_year", prices)).toBe("990\u00a0Kč ročně")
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
