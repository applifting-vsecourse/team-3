import { describe, expect, it } from "vitest"

import { aRecap } from "./aRecap"
import {
  busiestMonths,
  comparisonSentence,
  firstTimesSentence,
  missedSentence,
  nextReason,
  periodLabel,
  recapTitle,
  tipLine,
  topActivitySentence,
  unfilledSentence,
} from "./recapCopy"
import { recapImageAlt, recapImageText, recapStats } from "./recapImageText"

const friend = (nickname: string) => ({ id: nickname, nickname, fullName: null })

describe("recap copy", () => {
  it("names a month and a year", () => {
    expect(recapTitle("2026-11")).toBe("Tvůj listopad v kostce")
    expect(recapTitle("2026")).toBe("Tvůj rok 2026 v kostce")
    expect(periodLabel("2026-11")).toBe("Listopad 2026")
    expect(periodLabel("2026")).toBe("Rok 2026")
  })

  it.each([
    [1, "Přitom se v okolí konala 1 akce podle tvého gusta."],
    [3, "Přitom se v okolí konaly 3 akce podle tvého gusta."],
    [12, "Přitom se v okolí konalo 12 akcí podle tvého gusta."],
  ])("counts %i missed events in Czech", (count, sentence) => {
    expect(missedSentence(count)).toBe(sentence)
  })

  it.each([
    [1, "1 tvoje akce se nenaplnila."],
    [5, "5 tvých akcí se nenaplnilo."],
  ])("counts %i unfilled events in Czech", (count, sentence) => {
    expect(unfilledSentence(count)).toBe(sentence)
  })

  it("names at most three activities tried for the first time", () => {
    expect(firstTimesSentence(["lezení"])).toBe("Poprvé: lezení.")
    expect(firstTimesSentence(["lezení", "padel", "šachy", "běh"])).toBe(
      "Poprvé: lezení, padel, šachy a další.",
    )
  })

  it("sets the main activity against all the events", () => {
    expect(topActivitySentence(3, 5)).toBe("3 z 5 akcí.")
    expect(topActivitySentence(2, 2)).toBe("Nic jiného to tentokrát nebylo.")
  })

  it("names every busiest month, unless too many share it", () => {
    const year = (...busy: number[]) =>
      Array.from({ length: 12 }, (_, month) => (busy.includes(month) ? 2 : 0))
    expect(busiestMonths(year(2))).toBe("Nejvíc akcí má březen.")
    expect(busiestMonths(year(2, 4))).toBe("Nejvíc akcí mají březen a květen.")
    expect(busiestMonths(year(0, 1, 2, 3))).toBe("Nejvíc za měsíc: 2 akce.")
  })

  it("compares with the period before", () => {
    const recap = aRecap()
    const before = (events: number) => ({ ...recap.numbers, events })
    expect(comparisonSentence(recap, before(1))).toBe("O 2 akce víc než měsíc předtím.")
    expect(comparisonSentence(recap, before(4))).toBe("O 1 akci míň než měsíc předtím.")
    expect(comparisonSentence(recap, before(3))).toBe("Stejně akcí jako měsíc předtím.")
  })

  it("puts friends before what the event still needs", () => {
    expect(nextReason({ friends: [friend("Petr")], missingToMin: 2 })).toBe("Petr jde")
    expect(nextReason({ friends: [friend("Petr"), friend("Jana")], missingToMin: 0 })).toBe(
      "Petr a Jana jdou",
    )
    expect(nextReason({ friends: [], missingToMin: 2 })).toBe("Do minima chybí 2")
    expect(nextReason({ friends: [], missingToMin: 0 })).toBeNull()
  })

  it("says where an event is and how far", () => {
    const [tip] = aRecap().next
    expect(tipLine(tip!)).toMatch(/18:00 · Praha 8 · 2 km od tebe$/)
  })
})

describe("the shared image", () => {
  it("never names anyone", () => {
    expect(JSON.stringify(recapImageText(aRecap()))).not.toContain("Petr")
  })

  it("says the same to a screen reader", () => {
    expect(recapImageAlt(recapImageText(aRecap()))).toBe(
      "Listopad 2026. Týmový hráč. Nikdy na vlastní pěst, vždycky v partě. 3 akce, 5 hodin, 1 aktivita",
    )
  })

  it("counts people where no event says when it ends", () => {
    const recap = aRecap({ numbers: { events: 3, hours: null, activities: 1 } })
    expect(recapStats(recap)[1]).toEqual({ value: 5, unit: "lidí" })
  })
})
