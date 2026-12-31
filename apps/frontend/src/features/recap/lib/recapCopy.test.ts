import { describe, expect, it } from "vitest"

import { aCouchRecap, aRecap } from "./aRecap"
import {
  activityKicker,
  buddyKicker,
  buddyLine,
  buddyTitle,
  busiestMonths,
  comparisonSentence,
  counted,
  daysSentence,
  firstTimesSentence,
  HELD,
  inPeriod,
  introSentence,
  missedSentence,
  nextReason,
  periodLabel,
  personaReason,
  plusCardLine,
  recapTitle,
  tipDayParts,
  tipLine,
  topActivitySentence,
  UNFILLED,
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

  it("names at most three activities tried for the first time", () => {
    expect(firstTimesSentence(["lezení"])).toBe("Poprvé: lezení.")
    expect(firstTimesSentence(["lezení", "padel", "šachy", "běh"])).toBe(
      "Poprvé: lezení, padel, šachy a další.",
    )
  })

  it("sets the main activity against all the events", () => {
    expect(topActivitySentence(3, 5)).toBe("3 z 5 akcí.")
    expect(topActivitySentence(2, 4)).toBe("2 ze 4 akcí.")
    expect(topActivitySentence(2, 2)).toBe("Nic jiného to tentokrát nebylo.")
    expect(topActivitySentence(1, 1)).toBe("Jedna akce, a už je o čem vyprávět.")
  })

  it("calls nothing the most frequent in a tie", () => {
    const [florbal] = aRecap().activities
    const with2 = (first: number, second: number) =>
      activityKicker([
        { ...florbal!, count: first },
        { ...florbal!, count: second },
      ])
    expect(with2(3, 1)).toBe("Nejčastěji")
    expect(with2(2, 2)).toBe("Mezi nejčastějšími")
    expect(with2(1, 1)).toBe("Pokaždé něco jiného")
    expect(activityKicker(aRecap().activities)).toBe("Tvoje aktivita")
  })

  it("says how my events ended", () => {
    expect([1, 2, 5].map((count) => counted(count, HELD))).toEqual([
      "1 se konala",
      "2 se konaly",
      "5 se konalo",
    ])
    expect(counted(1, UNFILLED)).toBe("1 se nenaplnila")
  })

  it("sums up on the cover only what there was", () => {
    expect(introSentence(aRecap())).toBe("3 akce, 1 aktivita a 5 lidí. Pojď se podívat zpátky.")
    const organizing = { organized: 2, held: 0, people: 0, unfilled: 2, toppable: 0 }
    expect(introSentence(aCouchRecap({ organizing }))).toBe(
      "2 tvoje akce. Podívej se, jak to dopadlo.",
    )
    expect(introSentence(aCouchRecap())).toMatch(/^Tentokrát v klidu/)
  })

  it("gives the persona its reason from the data", () => {
    expect(personaReason(aRecap({ persona: "night" }))).toBe(
      "Většina tvých akcí začínala v 19:00 nebo později.",
    )
    const starter = aRecap({ persona: "starter", numbers: { events: 1, hours: 2, activities: 1 } })
    expect(personaReason(starter)).toBe("1 akce za listopad: florbal.")
    // organized one, was nowhere
    expect(personaReason(aCouchRecap({ persona: "starter" }))).toBeNull()
  })

  it("puts the days and the month in their cases", () => {
    expect(daysSentence("2026-11", [3, 10, 21])).toBe("Dny s akcí: 3., 10. a 21. listopadu")
    expect(daysSentence("2026-09", [5])).toBe("Dny s akcí: 5. září")
    expect(inPeriod("2026-02")).toBe("v únoru")
    expect(inPeriod("2026")).toBe("v roce 2026")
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

  it("has the day for a poster", () => {
    expect(tipDayParts(aRecap().next[0]!)).toEqual({
      weekday: "čtvrtek",
      day: "10.",
      month: "prosince",
    })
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
      "Listopad 2026. Týmový duch. Nikdy na vlastní pěst, vždycky v partě. 3 akce, 5 hodin, 1 aktivita",
    )
  })

  it("counts people where no event says when it ends", () => {
    const recap = aRecap({ numbers: { events: 3, hours: null, activities: 1 } })
    expect(recapStats(recap)[1]).toEqual({ value: 5, unit: "lidí" })
  })
})

describe("„S kým příště?“", () => {
  const mine = { activity: { name: "Běh" }, count: 3 }

  it("names the activity and my own count over the title, for a month and for a year", () => {
    expect(buddyKicker("2026-11", mine)).toBe("Běh · 3×\u00a0za\u00a0listopad")
    expect(buddyKicker("2026", mine)).toBe("Běh · 3×\u00a0za\u00a0rok\u00a02026")
  })

  it("asks who to go with next time, in words that don't part at the line's end", () => {
    expect(buddyTitle(mine)).toBe("S kým\u00a0příště?")
    expect(buddyLine(mine)).toBe("Najdi ve svém okolí lidi, které baví to samé.")
  })

  it("after a period at home says why to look, without an activity or a number", () => {
    expect(buddyKicker("2026-11", null)).toBeUndefined()
    expect(buddyTitle(null)).toBe("Ve dvou se jde líp")
    expect(buddyLine(null)).toBe("V Najdi parťáka potkáš lidi z okolí, které baví to samé.")
    expect(buddyLine(mine)).not.toMatch(/\d/)
  })
})

describe("„Co navíc s Plus“", () => {
  const limits = {
    partnersPerDay: { free: 3, plus: 50 },
    toppingsPerMonth: 3,
    promotionsPerMonth: 1,
  }

  it.each([
    [1, "1 tvoje akce se nenaplnila."],
    [5, "5 tvých akcí se nenaplnilo."],
  ])("counts %i unfilled events in Czech", (count, sentence) => {
    expect(unfilledSentence(count)).toBe(sentence)
  })

  it("puts Free against Plus in a sentence with the plans' own numbers", () => {
    expect(plusCardLine(limits, null)).toBe(
      "V Najdi parťáka můžeš denně přidat 3 lidi zdarma, s Plus až 50. K tomu každý měsíc 3 topování a 1 promování v ceně.",
    )
  })

  it.each([
    [1, "přidat 1 člověka zdarma, s Plus až 50."],
    [20, "přidat 20 lidí zdarma, s Plus až 50."],
    [0, "V Najdi parťáka můžeš s Plus denně přidat až 50 lidí."],
  ])("says Free's daily limit of %i in Czech", (free, part) => {
    const line = plusCardLine({ ...limits, partnersPerDay: { free, plus: 50 } }, null)
    expect(line).toContain(part)
  })

  it("starts from the organizer's own events that didn't fill, and promises no result", () => {
    const line = plusCardLine(limits, { unfilled: 2 })
    expect(line).toBe(
      "2 tvoje akce se nenaplnily. S Plus máš každý měsíc 3 topování a 1 promování v ceně a v Najdi parťáka přidáš až 50 lidí denně.",
    )
    expect(line).not.toMatch(/naplní|zaručen|určitě|první míst|víc lidí/i)
    expect(plusCardLine(limits, { unfilled: 0 })).toMatch(/^S Plus máš každý měsíc/)
  })

  it("says nothing of what Free gets once, and promises no free month or trial", () => {
    for (const line of [
      plusCardLine(limits, null),
      plusCardLine(limits, { unfilled: 2 }),
      plusCardLine(undefined, null),
      plusCardLine(undefined, { unfilled: 2 }),
    ]) {
      expect(line).not.toMatch(
        /měsíc zdarma|zdarma na|topování zdarma|promování zdarma|na zkoušku|vyzkoušet|na Free (nemáš|žádn)|bez Plus/i,
      )
    }
  })

  it("says no number until the plans are read", () => {
    expect(plusCardLine(undefined, null)).not.toMatch(/\d/)
    expect(plusCardLine(undefined, { unfilled: 2 })).not.toMatch(/\d/)
  })
})
