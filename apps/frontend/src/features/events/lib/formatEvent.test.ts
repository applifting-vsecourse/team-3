import { describe, expect, it } from "vitest"

import { anEvent } from "@/features/events/test/anEvent"

import {
  approvalModeLabel,
  capacityStatus,
  endOfPragueDay,
  eventCountLabel,
  eventDateParts,
  eventRatingLabel,
  formatEventDay,
  formatEventStart,
  formatEventTime,
  formatOnEventDay,
  formatRequestEventStart,
  formatStartInSentence,
  formatUntilDay,
  isEventInProgress,
  isEventNoIndex,
  isEventOver,
  organizerRatingLabel,
  pastEventCountLabel,
  pastEventFacts,
  placeName,
  showEventsLabel,
} from "./formatEvent"

describe("formatEventStart", () => {
  it("formats in Prague time, summer and winter", () => {
    expect(formatEventStart(new Date("2026-10-23T15:30:00.000Z"))).toBe("Pá 23. 10. · 17:30")
    // after the clocks go back on 25. 10.
    expect(formatEventStart(new Date("2026-10-26T07:00:00.000Z"))).toBe("Po 26. 10. · 8:00")
  })
})

describe("formatEventTime", () => {
  const start = new Date("2026-10-23T15:30:00.000Z")

  it("is just the start when there is no end", () => {
    expect(formatEventTime(start, null)).toBe("Pá 23. 10. · 17:30")
  })

  it("adds the end time on the same day", () => {
    expect(formatEventTime(start, new Date("2026-10-23T17:30:00.000Z"))).toBe(
      "Pá 23. 10. · 17:30–19:30",
    )
  })

  it("adds the end's day when it ends after midnight in Prague", () => {
    // 22:30 UTC is already Saturday 0:30 in Prague
    expect(formatEventTime(start, new Date("2026-10-23T22:30:00.000Z"))).toBe(
      "Pá 23. 10. · 17:30 – So 24. 10. · 0:30",
    )
  })

  it("adds the year for the „Kdy“ row (Figma A-05d)", () => {
    expect(formatEventTime(start, new Date("2026-10-23T17:30:00.000Z"), { hasYear: true })).toBe(
      "Pá 23. 10. 2026 · 17:30–19:30",
    )
    // the year is Prague's: 23:30 UTC on New Year's Eve is already 2027 there
    expect(
      formatEventTime(new Date("2026-12-31T20:00:00.000Z"), new Date("2026-12-31T23:30:00.000Z"), {
        hasYear: true,
      }),
    ).toBe("Čt 31. 12. 2026 · 21:00 – Pá 1. 1. 2027 · 0:30")
  })
})

describe("approvalModeLabel", () => {
  it("names both ways of joining", () => {
    expect(approvalModeLabel("open")).toBe("Bez schválení – kdo se přihlásí, je na akci")
    expect(approvalModeLabel("approval")).toBe("Se schválením organizátora")
  })
})

describe("placeName", () => {
  it("takes the address up to the first comma", () => {
    expect(placeName("Kavárna Pražírna, Dělnická 12, Praha 7")).toBe("Kavárna Pražírna")
    expect(placeName("Stromovka")).toBe("Stromovka")
  })
})

describe("capacityStatus", () => {
  it("missing people, free places, full", () => {
    expect(capacityStatus(anEvent({ missingToMin: 2 }))).toEqual({ kind: "missing", missing: 2 })
    expect(capacityStatus(anEvent())).toEqual({ kind: "free", freeSpots: 8 })
    expect(capacityStatus(anEvent({ isFull: true, freeSpots: 0 }))).toEqual({ kind: "full" })
  })
})

// Figma Karta akce › Datum, in Prague time wherever the browser is
describe("eventDateParts", () => {
  it("the weekday, the day and the time for the date tile", () => {
    expect(eventDateParts(new Date("2026-10-23T15:30:00.000Z"))).toEqual({
      weekday: "Pá",
      day: "23",
      time: "17:30",
    })
  })
})

describe("formatEventDay", () => {
  it("a past event's day without the time", () => {
    expect(formatEventDay(new Date("2026-10-19T16:00:00.000Z"))).toBe("Po 19. 10.")
  })
})

describe("the day inside a sentence (QA-16)", () => {
  it.each([
    ["2026-10-19", "v pondělí 19. 10.", "do pondělí 19. 10."],
    ["2026-10-20", "v úterý 20. 10.", "do úterý 20. 10."],
    ["2026-10-21", "ve středu 21. 10.", "do středy 21. 10."],
    ["2026-10-22", "ve čtvrtek 22. 10.", "do čtvrtka 22. 10."],
    ["2026-10-23", "v pátek 23. 10.", "do pátku 23. 10."],
    ["2026-10-24", "v sobotu 24. 10.", "do soboty 24. 10."],
    ["2026-10-25", "v neděli 25. 10.", "do neděle 25. 10."],
  ])("%s → „%s“, „%s“", (day, on, until) => {
    const date = new Date(`${day}T16:00:00.000Z`)
    expect(formatOnEventDay(date)).toBe(on)
    expect(formatUntilDay(date)).toBe(until)
  })

  it("takes the day in Prague: 23:30 UTC on Sunday is already Monday", () => {
    expect(formatOnEventDay(new Date("2026-10-25T23:30:00.000Z"))).toBe("v pondělí 26. 10.")
  })
})

describe("pastEventFacts (#70)", () => {
  it.each([
    [6, "sešlo se 6"],
    [3, "sešli se 3"],
    [1, "sešel se 1"],
    [0, "sešlo se 0"],
  ])("%i came: „%s“", (approvedCount, label) => {
    expect(pastEventFacts({ ...anEvent({ approvedCount }), visibility: "public" })).toBe(label)
  })

  it("members-only is the card's tag, not the line (QA-13)", () => {
    expect(pastEventFacts({ ...anEvent({ approvedCount: 6 }), visibility: "members" })).toBe(
      "sešlo se 6",
    )
  })

  it("below its minimum says why it didn't take place (#61)", () => {
    expect(
      pastEventFacts({ ...anEvent({ approvedCount: 2, missingToMin: 2 }), visibility: "public" }),
    ).toBe("do minima chyběli 2 lidé")
    expect(
      pastEventFacts({ ...anEvent({ approvedCount: 0, missingToMin: 4 }), visibility: "public" }),
    ).toBe("nikdo se nepřihlásil")
  })
})

describe("pastEventCountLabel (#61)", () => {
  it("uses Czech plural forms", () => {
    expect([1, 2, 4, 5, 200].map((n) => pastEventCountLabel(n))).toEqual([
      "1 proběhlá akce",
      "2 proběhlé akce",
      "4 proběhlé akce",
      "5 proběhlých akcí",
      "Víc než 200 proběhlých akcí",
    ])
  })
})

describe("eventRatingLabel (#61)", () => {
  it("the average with its count, nothing without ratings", () => {
    expect(eventRatingLabel({ average: 4.5, count: 3 })).toBe("★ 4,5 (3 hodnocení)")
    expect(eventRatingLabel({ average: null, count: 0 })).toBeUndefined()
    expect(eventRatingLabel(null)).toBeUndefined()
  })
})

describe("organizerRatingLabel (PO-04, #532)", () => {
  const rating = { average: 4.6, count: 12 }

  it("names whose rating it is, with its count", () => {
    expect(organizerRatingLabel({ group: null, organizerRating: rating })).toBe(
      "Organizátor · ★ 4,6 (12 hodnocení)",
    )
    // a group's event is in the pick by the group's rating
    expect(organizerRatingLabel({ group: { id: "g1" }, organizerRating: rating })).toBe(
      "Skupina · ★ 4,6 (12 hodnocení)",
    )
  })

  it("says nothing outside the pick or without ratings", () => {
    expect(organizerRatingLabel({ group: null })).toBeUndefined()
    expect(organizerRatingLabel({ group: null, organizerRating: null })).toBeUndefined()
    expect(
      organizerRatingLabel({ group: null, organizerRating: { average: null, count: 0 } }),
    ).toBeUndefined()
  })
})

describe("eventCountLabel", () => {
  it("uses Czech plural forms", () => {
    expect([0, 1, 2, 4, 5, 24].map((n) => eventCountLabel(n))).toEqual([
      "0 akcí",
      "1 akce",
      "2 akce",
      "4 akce",
      "5 akcí",
      "24 akcí",
    ])
  })
})

describe("formatRequestEventStart (#175)", () => {
  it("is the start inside a sentence, in Prague time", () => {
    expect(formatRequestEventStart(new Date("2026-10-23T15:30:00.000Z"))).toBe("pá 23. 10. v 17:30")
    expect(formatRequestEventStart(new Date("2026-10-26T07:00:00.000Z"))).toBe("po 26. 10. v 8:00")
  })
})

describe("formatStartInSentence", () => {
  // Fri 23. 10. 2026 17:30 Prague time
  const start = new Date("2026-10-23T15:30:00.000Z")

  it.each([
    ["2026-10-23T06:00:00.000Z", "dnes v 17:30"],
    ["2026-10-22T21:30:00.000Z", "zítra v 17:30"],
    ["2026-10-19T08:00:00.000Z", "v pátek v 17:30"],
    ["2026-10-16T08:00:00.000Z", "23. 10. v 17:30"],
  ])("from %s: „%s“", (now, text) => {
    expect(formatStartInSentence(start, new Date(now))).toBe(text)
  })

  it("names the day with its preposition (ve středu, ve čtvrtek)", () => {
    const monday = new Date("2026-10-19T08:00:00.000Z")
    expect(formatStartInSentence(new Date("2026-10-21T16:00:00.000Z"), monday)).toBe(
      "ve středu v 18:00",
    )
    expect(formatStartInSentence(new Date("2026-10-22T16:00:00.000Z"), monday)).toBe(
      "ve čtvrtek v 18:00",
    )
  })
})

describe("isEventInProgress (#272)", () => {
  const startsAt = new Date("2026-10-23T16:00:00.000Z") // 18:00 in Prague
  it("from its start until it is over, never when cancelled", () => {
    expect(
      isEventInProgress({ startsAt, endsAt: null }, new Date("2026-10-23T15:59:00.000Z")),
    ).toBe(false)
    expect(isEventInProgress({ startsAt, endsAt: null }, startsAt)).toBe(true)
    expect(
      isEventInProgress({ startsAt, endsAt: null }, new Date("2026-10-23T21:59:00.000Z")),
    ).toBe(true)
    expect(
      isEventInProgress({ startsAt, endsAt: null }, new Date("2026-10-23T22:00:00.000Z")),
    ).toBe(false)
    expect(
      isEventInProgress(
        { startsAt, endsAt: null, status: "cancelled" },
        new Date("2026-10-23T17:00:00.000Z"),
      ),
    ).toBe(false)
  })
})

describe("isEventOver (review #269)", () => {
  // Fri 23. 10. 2026 18:00 Prague time (CEST, +2)
  const startsAt = new Date("2026-10-23T16:00:00.000Z")

  it("without an end, an event is over only after its day ends in Prague", () => {
    expect(endOfPragueDay(startsAt)).toEqual(new Date("2026-10-23T22:00:00.000Z"))
    expect(isEventOver({ startsAt, endsAt: null }, new Date("2026-10-23T16:05:00.000Z"))).toBe(
      false,
    )
    expect(isEventOver({ startsAt, endsAt: null }, new Date("2026-10-23T22:00:00.000Z"))).toBe(true)
  })

  it("winter time: midnight is 23:00 UTC", () => {
    expect(endOfPragueDay(new Date("2026-12-04T17:00:00.000Z"))).toEqual(
      new Date("2026-12-04T23:00:00.000Z"),
    )
  })

  it("with an end, at the end", () => {
    const endsAt = new Date("2026-10-23T18:00:00.000Z")
    expect(isEventOver({ startsAt, endsAt }, new Date("2026-10-23T17:59:00.000Z"))).toBe(false)
    expect(isEventOver({ startsAt, endsAt }, endsAt)).toBe(true)
  })
})

describe("counts at the API's limit (#57)", () => {
  it("says there may be more than 200", () => {
    expect(eventCountLabel(199)).toBe("199 akcí")
    expect(eventCountLabel(200)).toBe("Víc než 200 akcí")
    expect(showEventsLabel(200)).toBe("Zobrazit víc než 200 akcí")
    expect(showEventsLabel(3)).toBe("Zobrazit 3 akce")
  })
})

describe("isEventNoIndex (QA-A431)", () => {
  it.each([
    [{ visibility: "public" as const }, false, false],
    [{ visibility: "private" as const }, false, true],
    [{ visibility: "members" as const }, false, true],
    [undefined, false, true],
    [undefined, true, false],
  ])("%o, loading %s: noindex %s", (event, isPending, isExpected) => {
    expect(isEventNoIndex(event, isPending)).toBe(isExpected)
  })
})
