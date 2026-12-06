import { describe, expect, it } from "vitest"

import {
  decisionsLine,
  newEventsLine,
  openReportsLine,
  percentOf,
  resolutionLabel,
  usersLine,
  weekChangeLabel,
  weekLabel,
} from "./stats"

describe("Statistiky texts (#353, Figma S-03)", () => {
  it("the resolution time: „1,4 dne“, whole days, hours under a day", () => {
    expect(resolutionLabel(33.6)).toBe("1,4 dne")
    expect(resolutionLabel(48)).toBe("2 dny")
    expect(resolutionLabel(24)).toBe("1 den")
    expect(resolutionLabel(120)).toBe("5 dní")
    expect(resolutionLabel(5.2)).toBe("5 hodin")
    expect(resolutionLabel(0.2)).toBe("1 hodina")
    expect(resolutionLabel(null)).toBe("–")
  })

  it("this week against the last one", () => {
    expect(weekChangeLabel({ count: 128, lastWeek: 114 })).toBe("+12 % proti minulému týdnu")
    expect(weekChangeLabel({ count: 90, lastWeek: 100 })).toBe("−10 % proti minulému týdnu")
    expect(weekChangeLabel({ count: 5, lastWeek: 5 })).toBe("±0 % proti minulému týdnu")
    expect(weekChangeLabel({ count: 5, lastWeek: 0 })).toBeNull()
  })

  it("the open reports: on how many targets, the oldest", () => {
    const now = new Date("2026-12-09T12:00:00Z")
    expect(
      openReportsLine(
        { count: 9, targets: 6, oldestAt: new Date("2026-12-05T10:00:00Z") },
        now,
      ),
    ).toBe("na 6 cílech · nejstarší 4 dny")
    expect(
      openReportsLine({ count: 1, targets: 1, oldestAt: new Date("2026-12-09T08:00:00Z") }, now),
    ).toBe("na 1 cíli · nejstarší dnes")
    expect(openReportsLine({ count: 0, targets: 0, oldestAt: null }, now)).toBe("nic nečeká")
  })

  it("who created the new events, users without a gender", () => {
    expect(newEventsLine({ count: 46, organizers: 39, groups: 6 })).toBe(
      "od 39 organizátorů a 6 skupin",
    )
    expect(newEventsLine({ count: 2, organizers: 1, groups: 0 })).toBe("od 1 organizátora")
    expect(usersLine({ count: 23, total: 189, blocked: 1 })).toBe("189 celkem · zablokováno: 1")
    expect(usersLine({ count: 0, total: 10, blocked: 0 })).toBe("10 celkem")
  })

  it("the interventions by kind, only those there were", () => {
    expect(
      decisionsLine({
        total: 14,
        deactivations: 6,
        blocks: 3,
        dismissals: 5,
        deletedRatings: 0,
        reverted: 1,
      }),
    ).toBe("6 deaktivací · 3 blokace · 5 zamítnutí")
    expect(percentOf(1, 14)).toBe(7)
    expect(percentOf(0, 0)).toBeNull()
  })

  it("a week's Monday under its bar, in Prague", () => {
    // Monday 13. 10. 00:00 in Prague is Sunday 22:00 UTC
    expect(weekLabel(new Date("2026-10-12T22:00:00Z"))).toBe("13.10.")
  })
})
