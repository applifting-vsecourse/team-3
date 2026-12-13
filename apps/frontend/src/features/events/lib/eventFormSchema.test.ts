import { describe, expect, it } from "vitest"

import {
  capacityIssue,
  maxFloorMessage,
  offAppNumber,
  priceProblem,
} from "@/features/events/lib/eventFormSchema"

describe("priceProblem", () => {
  it("asks nothing of an event that isn't paid", () => {
    expect(priceProblem("none", "")).toBeNull()
    expect(priceProblem("free", "abc")).toBeNull()
  })

  it.each([
    ["", "Vyplň cenu, nebo zvol „Zdarma“ či „Neuvádět“"],
    ["12,50", "Zadej cenu celými korunami"],
    ["0", "Cena musí být aspoň 1 Kč, jinak zvol „Zdarma“"],
    ["100001", "Nejvýš 100 000 Kč"],
  ])("a paid event's price „%s“: %s", (price, message) => {
    // the thousands separator is a no-break space in Czech
    expect(priceProblem("paid", price)?.replace(/\s/g, " ")).toBe(message)
  })

  it("takes whole crowns up to the maximum", () => {
    expect(priceProblem("paid", "1")).toBeNull()
    expect(priceProblem("paid", "100000")).toBeNull()
  })
})

describe("offAppNumber", () => {
  it("empty is 0, a whole number is itself, anything else null", () => {
    expect(offAppNumber("")).toBe(0)
    expect(offAppNumber(" 3 ")).toBe(3)
    expect(offAppNumber("-1")).toBeNull()
    expect(offAppNumber("2.5")).toBeNull()
  })
})

describe("maxFloorMessage", () => {
  it("names the people off the app only when there are some", () => {
    expect(maxFloorMessage(4, 0)).toBe("Maximum nejde snížit pod počet přihlášených (4)")
    expect(maxFloorMessage(4, 2)).toBe(
      "Maximum nejde snížit pod počet lidí, kteří jdou (6: 4 z aplikace a 2 mimo ni)",
    )
  })
})

describe("capacityIssue", () => {
  const values = (maxParticipants: string, offAppCount: string, minParticipants = "1") => ({
    maxParticipants,
    minParticipants,
    offAppCount,
  })

  it("nothing while everyone fits, without a maximum, or when max < min says it", () => {
    expect(capacityIssue(values("10", "4"), 6, 0)).toBeNull()
    expect(capacityIssue(values("", "40"), 6, 0)).toBeNull()
    expect(capacityIssue(values("3", "", "5"), 6, 0)).toBeNull()
  })

  it("more people off the app than places left: the off-app field's error", () => {
    expect(capacityIssue(values("10", "5"), 6, 0)).toEqual({
      path: "offAppCount",
      message: "Mimo aplikaci můžeš zadat nejvýš 4, víc míst akce nemá",
    })
    expect(capacityIssue(values("6", "1"), 6, 0)).toEqual({
      path: "offAppCount",
      message: "Místa už zabrali přihlášení z aplikace, lidi mimo aplikaci přidat nejde",
    })
  })

  it("a maximum lowered under those in: the maximum's error, with what to do", () => {
    expect(capacityIssue(values("5", ""), 6, 0)).toEqual({
      path: "maxParticipants",
      message:
        "Maximum nejde snížit pod počet přihlášených (6). Když se všichni nevejdou, napiš jim nebo někoho odeber ve správě akce.",
    })
  })

  it("the saved people off the app count while the typed number isn't one", () => {
    expect(capacityIssue(values("7", "x"), 6, 2)?.path).toBe("maxParticipants")
  })
})
