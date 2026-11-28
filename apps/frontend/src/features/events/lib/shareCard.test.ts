import { describe, expect, it } from "vitest"

import { anOccupancy } from "@/test/anOccupancy"

import {
  shareCardText,
  shareImageFileName,
  shareMessage,
  shareOccupancy,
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
  activity: { slug: "volejbal", name: "Volejbal" },
  locality: { name: "Praha 4" },
  ...anOccupancy(3, 4, 8),
}

describe("shareOccupancy", () => {
  it("puts the count first, then what is missing (Strava's stat line)", () => {
    expect(shareOccupancy(anOccupancy(3, 4, 8))).toBe("3 z 8 · chybí 1")
  })

  it("says the free places once the minimum is reached", () => {
    expect(shareOccupancy(anOccupancy(5, 4, 12))).toBe("5 z 12 · 7 volných míst")
    expect(shareOccupancy(anOccupancy(7, 4, 8))).toBe("7 z 8 · 1 volné místo")
  })

  it("says full when full, and never full without a maximum", () => {
    expect(shareOccupancy(anOccupancy(8, 4, 8))).toBe("8 z 8 · plno")
    expect(shareOccupancy(anOccupancy(5, 4, null))).toBe("5 lidí · volná místa")
  })
})

describe("shareCardText", () => {
  it("builds every line of the image from the event", () => {
    expect(shareCardText(event, "https://hobbyhub.cz/akce/e1")).toEqual({
      activity: "Volejbal",
      title: "Volejbal na Pankráci",
      when: "Pá 23. 10. · 17:30–19:30",
      place: "Hala Pankrác · Praha 4",
      occupancy: "3 z 8 · chybí 1",
      occupancyState: "missing",
      appName: "HobbyHub",
      shortUrl: "hobbyhub.cz/akce/e1",
    })
  })

  it("names the place once when the address is just the locality", () => {
    const text = shareCardText({ ...event, address: "Praha 4" }, "https://hobbyhub.cz/akce/e1")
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
    const text = shareCardText(event, "https://hobbyhub.cz/akce/e1")
    expect(shareMessage(text)).toBe(
      "Volejbal na Pankráci – pá 23. 10. · 17:30–19:30, Hala Pankrác · Praha 4. Přidáš se?",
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
    expect(shareImageFileName("Volejbal na Pankráci!", "Příběh")).toBe(
      "hobbyhub-volejbal-na-pankraci-pribeh.png",
    )
  })
})
