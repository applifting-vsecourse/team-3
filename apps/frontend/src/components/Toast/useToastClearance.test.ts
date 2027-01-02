import { describe, expect, it } from "vitest"

import { bottomCover, TOAST_BOTTOM, toastBottom } from "./useToastClearance"

describe("toastBottom (PO 26. 11., review #443)", () => {
  it("nothing marked: just above the bottom navigation", () => {
    expect(toastBottom([], 844)).toBe(TOAST_BOTTOM)
  })

  it("over the highest marked element, with a gap: the detail's bar after „Přijdu“", () => {
    // the bar holds „Máš místo“ and „Odhlásit se“ from 625 px down, the navigation from 780
    expect(toastBottom([625, 780], 844)).toBe(844 - 625 + 12)
  })

  it("never lower than above the navigation", () => {
    expect(toastBottom([800], 844)).toBe(TOAST_BOTTOM)
  })
})

describe("bottomCover: what a focused control must be scrolled clear of", () => {
  it("nothing marked: the bottom navigation", () => {
    expect(bottomCover([])).toBe(64)
  })

  it("a bar over the navigation counts with its real height, one row or two", () => {
    expect(bottomCover([{ bottom: 64, height: 65 }])).toBe(129)
    expect(bottomCover([{ bottom: 64, height: 133 }])).toBe(197)
  })

  it("an empty bar isn't drawn and covers nothing", () => {
    expect(bottomCover([{ bottom: 64, height: 0 }])).toBe(64)
  })

  it("on desktop the same controls stand in the page, without a `bottom`", () => {
    expect(bottomCover([{ bottom: NaN, height: 65 }])).toBe(64)
  })
})
