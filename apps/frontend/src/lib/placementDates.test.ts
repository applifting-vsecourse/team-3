import { describe, expect, it } from "vitest"

import { placementEndDay, placementEndWeekday, placementRange } from "./placementDates"

const now = new Date("2026-10-23T10:00:00.000Z")
const range = (from: string, to: string) => placementRange(new Date(from), new Date(to), now)

describe("placementEndDay", () => {
  it("the day in Prague, where the evening in UTC is already the next one", () => {
    expect(placementEndDay(new Date("2026-10-25T10:00:00.000Z"))).toBe("25. 10.")
    expect(placementEndDay(new Date("2026-10-24T22:30:00.000Z"))).toBe("25. 10.")
  })
})

describe("placementEndWeekday", () => {
  it("the day with its weekday, in Prague", () => {
    expect(placementEndWeekday(new Date("2026-10-24T10:00:00.000Z"))).toBe("so 24. 10.")
    expect(placementEndWeekday(new Date("2026-10-24T22:30:00.000Z"))).toBe("ne 25. 10.")
  })
})

describe("placementRange", () => {
  it("within a month says the month once", () => {
    expect(range("2026-10-09T10:00:00.000Z", "2026-10-12T10:00:00.000Z")).toBe("9.–12. 10.")
  })

  it("over two months says both", () => {
    expect(range("2026-09-30T10:00:00.000Z", "2026-10-02T10:00:00.000Z")).toBe("30. 9. – 2. 10.")
  })

  it("given back the same day is one day", () => {
    expect(range("2026-10-09T08:00:00.000Z", "2026-10-09T10:00:00.000Z")).toBe("9. 10.")
  })

  it("another year is said", () => {
    expect(range("2025-10-09T10:00:00.000Z", "2025-10-12T10:00:00.000Z")).toBe("9.–12. 10. 2025")
  })
})
