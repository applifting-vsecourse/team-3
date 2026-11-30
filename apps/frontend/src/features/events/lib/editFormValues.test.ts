import { describe, expect, it } from "vitest"

import { anEventDetail } from "@/features/events/test/anEvent"

import { editFormValues } from "./editFormValues"

describe("editFormValues", () => {
  it("keeps the practical info, so saving the form doesn't clear it (#543)", () => {
    const values = editFormValues(
      anEventDetail({ priceCzk: 120, level: "beginner", whatToBring: "Sálovky a pití" }),
    )

    expect(values).toMatchObject({
      priceCzk: 120,
      level: "beginner",
      whatToBring: "Sálovky a pití",
    })
  })

  it("an event without it starts the form at „Neuvádět“", () => {
    expect(editFormValues(anEventDetail({}))).toMatchObject({
      priceCzk: null,
      level: null,
      whatToBring: null,
    })
  })

  it("keeps the people off the app, so saving doesn't reset them (#556)", () => {
    expect(editFormValues(anEventDetail({ offAppCount: 3 })).offAppCount).toBe(3)
  })

  it("free is 0, not left out", () => {
    expect(editFormValues(anEventDetail({ priceCzk: 0 })).priceCzk).toBe(0)
  })
})
