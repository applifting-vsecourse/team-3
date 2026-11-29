import { describe, expect, it } from "vitest"

import { anOccupancy } from "@/test/anOccupancy"

import {
  shareCardText,
  shareDateTile,
  shareImageAlt,
  shareImageFileName,
  shareMessage,
  shareOccupancy,
  shareStats,
  shortUrl,
  wrapLines,
  type ShareableEvent,
} from "@/features/events/lib/shareCard"

const event: ShareableEvent = {
  id: "e1",
  title: "Volejbal na Pankráci",
  // Friday 23. 10. 2026, 17:30–19:30 Prague time
  startsAt: new Date("2026-10-23T15:30:00Z"),
  endsAt: new Date("2026-10-23T17:30:00Z"),
  address: "Hala Pankrác, Na Pankráci 1, Praha 4",
  lat: 50.05,
  lng: 14.43,
  activity: { slug: "volejbal", name: "Volejbal", category: { icon: "ball" } },
  locality: { name: "Praha 4" },
  imageKey: "own-photo",
  visibility: "public",
  group: null,
  ...anOccupancy(3, 4, 8),
}
const membersOnly: ShareableEvent = {
  ...event,
  title: "Tajný trénink",
  visibility: "members",
  group: { name: "Volejbal Pankrác" },
}
const link = "https://hobbyhub.cz/akce/e1"

describe("shareOccupancy", () => {
  it("puts the count first, then what is missing (Strava's stat line)", () => {
    expect(shareOccupancy(anOccupancy(3, 4, 8))).toBe("3 z 8 · chybí 1")
  })

  it("says the event takes place once the minimum is reached", () => {
    expect(shareOccupancy(anOccupancy(8, 6, 12))).toBe("8 z 12 · koná se")
    expect(shareOccupancy(anOccupancy(5, 4, null))).toBe("5 lidí · koná se")
  })

  it("says full when full", () => {
    expect(shareOccupancy(anOccupancy(8, 4, 8))).toBe("8 z 8 · plno")
  })
})

describe("shareCardText", () => {
  it("builds every line of the image from the event", () => {
    expect(shareCardText(event, link)).toEqual({
      isMembersOnly: false,
      activity: "Volejbal",
      activityIcon: "ball",
      title: "Volejbal na Pankráci",
      when: "Pá 23. 10. · 17:30",
      date: { weekday: "Pá", date: "23. 10.", time: "17:30" },
      place: "Hala Pankrác · Praha 4",
      occupancy: "3 z 8 · chybí 1",
      occupancyState: "missing",
      appName: "HobbyHub",
      shortUrl: "hobbyhub.cz/akce/e1",
    })
  })

  it("shows of a members-only event only what its link shows outside the group (A-05i)", () => {
    const text = shareCardText(membersOnly, link)

    expect(text).toMatchObject({
      isMembersOnly: true,
      activity: "Volejbal",
      title: "Akce jen pro členy skupiny",
      when: null,
      date: null,
      place: "Volejbal Pankrác",
      occupancy: null,
    })
    expect(JSON.stringify(text)).not.toContain("Tajný trénink")
    expect(JSON.stringify(text)).not.toContain("Hala Pankrác")
  })

  it("names the place once when the address is just the locality", () => {
    const text = shareCardText({ ...event, address: "Praha 4" }, link)
    expect(text.place).toBe("Praha 4")
  })
})

describe("shortUrl", () => {
  it("drops the scheme and a trailing slash", () => {
    expect(shortUrl("https://hobbyhub.cz/")).toBe("hobbyhub.cz")
    expect(shortUrl("http://localhost:5173/akce/e1")).toBe("localhost:5173/akce/e1")
  })
})

describe("shareMessage", () => {
  it("reads as a sentence", () => {
    expect(shareMessage(shareCardText(event, link))).toBe(
      "Volejbal na Pankráci – pá 23. 10. · 17:30, Hala Pankrác · Praha 4. Přidáš se?",
    )
  })

  it("keeps a members-only event's details out of the message", () => {
    expect(shareMessage(shareCardText(membersOnly, link))).toBe(
      "Akce jen pro členy skupiny Volejbal Pankrác. Přidáš se?",
    )
  })
})

describe("shareStats", () => {
  it("stacks when, where and how full, as Strava's stats", () => {
    expect(shareStats(shareCardText(event, link))).toEqual([
      { label: "Kdy", value: "Pá 23. 10. · 17:30" },
      { label: "Kde", value: "Hala Pankrác · Praha 4" },
      { label: "Parta", value: "3 z 8 · chybí 1" },
    ])
  })

  it("has only the group for a members-only event", () => {
    expect(shareStats(shareCardText(membersOnly, link))).toEqual([
      { label: "Skupina", value: "Volejbal Pankrác" },
    ])
  })
})

describe("shareDateTile", () => {
  it("splits the start into the tile's day, date and time (Prague time)", () => {
    // Sunday 6. 12. 2026, 18:00 in Prague
    expect(shareDateTile(new Date("2026-12-06T17:00:00Z"))).toEqual({
      weekday: "Ne",
      date: "6. 12.",
      time: "18:00",
    })
  })
})

describe("shareImageAlt", () => {
  it("reads every line the image shows", () => {
    expect(shareImageAlt("Nálepka", shareCardText(event, link))).toBe(
      "Nálepka: Volejbal, Volejbal na Pankráci, Pá 23. 10. · 17:30, Hala Pankrác · Praha 4, 3 z 8 · chybí 1, hobbyhub.cz/akce/e1",
    )
  })
})

describe("wrapLines", () => {
  // one unit per character, so widths are easy to count
  const measure = (line: string) => line.length

  it("breaks by whole words", () => {
    expect(wrapLines("Volejbal na Pankráci", 11, measure, 3)).toEqual(["Volejbal na", "Pankráci"])
  })

  it("keeps a short text on one line", () => {
    expect(wrapLines("Běh", 11, measure, 3)).toEqual(["Běh"])
  })

  it("ends a single line with an ellipsis (the card's stat values)", () => {
    expect(wrapLines("Hala Pankrác · Praha 4", 12, measure, 1)).toEqual(["Hala…"])
  })

  it("ends the last allowed line with an ellipsis", () => {
    expect(wrapLines("jedna dva tři čtyři pět šest", 10, measure, 2)).toEqual([
      "jedna dva",
      "tři čtyři…",
    ])
  })

  it("keeps a word longer than a line whole", () => {
    expect(wrapLines("Superdlouhéslovo a", 5, measure, 3)).toEqual(["Superdlouhéslovo", "a"])
  })
})

describe("shareImageFileName", () => {
  it("is readable and without diacritics", () => {
    expect(shareImageFileName("Volejbal na Pankráci!", "Story 9:16")).toBe(
      "hobbyhub-volejbal-na-pankraci-story-9-16.png",
    )
  })
})
