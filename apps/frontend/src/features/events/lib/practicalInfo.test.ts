import { describe, expect, it } from "vitest"

import { LEVEL_LABELS, priceLabel } from "./practicalInfo"

describe("priceLabel (#543)", () => {
  it("0 is free, a price is per person with Czech grouping", () => {
    expect(priceLabel(0)).toBe("Zdarma")
    expect(priceLabel(120)).toBe("120 Kč na osobu")
    expect(priceLabel(1500)).toBe("1 500 Kč na osobu")
  })

  it("an unknown price has no label, never „Zdarma“", () => {
    expect(priceLabel(null)).toBeNull()
    expect(priceLabel(undefined)).toBeNull()
  })
})

describe("LEVEL_LABELS (#543)", () => {
  it("names every level", () => {
    expect(Object.values(LEVEL_LABELS)).toEqual([
      "Pro všechny",
      "Začátečníci",
      "Středně pokročilí",
      "Pokročilí",
    ])
  })
})
