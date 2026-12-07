import { describe, expect, it } from "vitest"

import {
  areaPhrase,
  isoDay,
  missingNowAction,
  missingNowLabel,
  missingNowSentence,
  nextEventDay,
  nextEventWhen,
  startsIn,
  weekendDays,
  weekendLabel,
} from "@/features/events/lib/homeCopy"

describe("weekend (the API's pragueWeekendOf)", () => {
  it.each([
    ["Monday", "2026-11-02T10:00:00.000Z", "2026-11-07", "2026-11-08", "So 7. – Ne 8. 11."],
    // 23:30 UTC on Friday is Saturday 0:30 in Prague
    [
      "Saturday after midnight",
      "2026-11-06T23:30:00.000Z",
      "2026-11-07",
      "2026-11-08",
      "So 7. – Ne 8. 11.",
    ],
    ["Sunday", "2026-11-08T12:00:00.000Z", "2026-11-08", "2026-11-08", "Ne 8. 11."],
    [
      "across months",
      "2026-10-29T12:00:00.000Z",
      "2026-10-31",
      "2026-11-01",
      "So 31. 10. – Ne 1. 11.",
    ],
  ])("%s", (_, now, from, to, label) => {
    const days = weekendDays(new Date(now))
    expect([isoDay(days.from), isoDay(days.to)]).toEqual([from, to])
    expect(weekendLabel(new Date(now))).toBe(label)
  })
})

describe("startsIn", () => {
  const now = new Date("2026-11-08T10:00:00.000Z")
  it.each([
    ["2026-11-08T20:00:00.000Z", "dnes"],
    // 23:30 UTC is already Monday in Prague
    ["2026-11-08T23:30:00.000Z", "zítra"],
    ["2026-11-10T17:00:00.000Z", "za 2 dny"],
    ["2026-11-12T17:00:00.000Z", "za 4 dny"],
    ["2026-11-13T17:00:00.000Z", "za 5 dní"],
  ])("%s → %s", (startsAt, label) => {
    expect(startsIn(new Date(startsAt), now)).toBe(label)
  })
})

describe("the panel's words", () => {
  it("„Teď chybí jeden“ is the brand's phrase for one, more are numbers", () => {
    expect(missingNowLabel(1)).toBe("Teď chybí jeden")
    expect(missingNowLabel(3)).toBe("Teď chybí 3")
  })

  const open = { approvalMode: "open" } as const

  it("the sentence has the numbers; nobody yet is said so", () => {
    expect(
      missingNowSentence({
        ...open,
        approvedCount: 5,
        offAppCount: 0,
        maxParticipants: 10,
        missingToMin: 1,
      }),
    ).toBe("5 z 10 už jde, do minima chybí 1. Přijď a akce se koná.")
    expect(
      missingNowSentence({
        ...open,
        approvedCount: 0,
        offAppCount: 0,
        maxParticipants: 8,
        missingToMin: 3,
      }),
    ).toBe("Zatím nikdo nejde, do minima chybí 3.")
  })

  it("counts the people off the app (#556): somebody goes, though nobody signed up here", () => {
    expect(
      missingNowSentence({
        ...open,
        approvedCount: 0,
        offAppCount: 2,
        maxParticipants: 8,
        missingToMin: 1,
      }),
    ).toBe("2 z 8 už jde, do minima chybí 1. Přijď a akce se koná.")
  })
})

// QA-06: a request the organizer approves is no promise the visitor alone keeps
describe("an event where the organizer approves", () => {
  it("the sentence and the button ask, they don't promise", () => {
    expect(
      missingNowSentence({
        approvalMode: "approval",
        approvedCount: 5,
        offAppCount: 0,
        maxParticipants: 12,
        missingToMin: 1,
      }),
    ).toBe("5 z 12 už jde, do minima chybí 1. Když tě organizátor schválí, akce se koná.")
    expect(missingNowAction("approval")).toBe("Poslat žádost")
    expect(missingNowAction("open")).toBe("Doplnit partu")
  })
})

describe("areaPhrase", () => {
  it("all of Czechia, a city, a district (its whole city)", () => {
    expect(areaPhrase(null)).toBe("v celém Česku")
    expect(areaPhrase({ name: "Brno", isDistrict: false })).toBe("v lokalitě Brno")
    expect(areaPhrase({ name: "Praha 3", isDistrict: true })).toBe("v okolí lokality Praha 3")
  })
})

describe("Tvoje nejbližší akce (N42)", () => {
  // Thursday 22. 10. 2026, as in Figma A-01p
  const now = new Date("2026-10-22T10:00:00.000Z")

  it("the day in full: „Sobota 24.“, in Prague's calendar", () => {
    expect(nextEventDay(new Date("2026-10-24T16:00:00.000Z"))).toBe("Sobota 24.")
    // 23:30 UTC is already Thursday in Prague
    expect(nextEventDay(new Date("2026-10-28T23:30:00.000Z"))).toBe("Čtvrtek 29.")
  })

  it.each([
    ["2026-10-23T16:00:00.000Z", "zítra"],
    ["2026-10-24T16:00:00.000Z", "za 2 dny"],
    ["2026-10-25T16:00:00.000Z", "za 3 dny"],
    ["2026-10-26T16:00:00.000Z", "příští týden"],
    ["2026-10-29T16:00:00.000Z", "příští týden"],
    ["2026-11-01T16:00:00.000Z", "příští týden"],
    ["2026-11-03T16:00:00.000Z", "za 12 dní"],
  ])("%s → %s", (startsAt, label) => {
    expect(nextEventWhen(new Date(startsAt), now)).toBe(label)
  })

  it("on Sunday, Monday is „zítra“, not next week", () => {
    expect(
      nextEventWhen(new Date("2026-10-26T16:00:00.000Z"), new Date("2026-10-25T10:00:00.000Z")),
    ).toBe("zítra")
  })
})
