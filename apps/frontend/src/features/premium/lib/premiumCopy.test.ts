import { describe, expect, it } from "vitest"

import {
  formatPrice,
  formatToppingEnd,
  productFromSearch,
  toppingQuestion,
  toppingsDetail,
  toppingsLeftLabel,
  zOrZe,
} from "./premiumCopy"

describe("premium copy (#354, #69)", () => {
  it("the dialog's question as the PO wrote it: „Použít 1 ze 3 topování?“", () => {
    expect(toppingQuestion(3)).toBe("Použít 1 ze 3 topování?")
    expect(toppingQuestion(2)).toBe("Použít 1 z 2 topování?")
    expect(toppingQuestion(5)).toBe("Použít 1 z 5 topování?")
    expect(toppingQuestion(1)).toBe("Použít tvoje poslední topování?")
  })

  it("„z“ or „ze“ by how the number is read", () => {
    expect([2, 3, 4, 5, 7, 13, 17, 20, 30, 41, 100].map((n) => `${zOrZe(n)} ${n}`)).toEqual([
      "z 2",
      "ze 3",
      "ze 4",
      "z 5",
      "ze 7",
      "ze 13",
      "ze 17",
      "z 20",
      "ze 30",
      "ze 41",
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
    expect(toppingsDetail({ fromPlan: 0, purchased: 0, total: 0, refillsAt: null })).toBe("")
  })

  it("prices and the end of a topping in Prague time", () => {
    expect(formatPrice(99)).toBe("99 Kč")
    expect(formatToppingEnd(new Date("2026-12-06T17:00:00Z"))).toBe("ne 6. 12. 18:00")
  })

  it("the URL's Czech product", () => {
    expect(productFromSearch("topovani")).toBe("topping")
    expect(productFromSearch("plus")).toBe("plus")
  })
})
