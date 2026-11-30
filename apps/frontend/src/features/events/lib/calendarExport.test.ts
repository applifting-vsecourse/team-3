import { describe, expect, it } from "vitest"

import {
  buildIcs,
  escapeText,
  foldLine,
  formatUtc,
  googleCalendarUrl,
  icsFileName,
  type CalendarEvent,
} from "./calendarExport"

const octets = (line: string) => new TextEncoder().encode(line).length

const event: CalendarEvent = {
  id: "e1",
  title: "Deskovky; po práci, s pizzou",
  // 18:00 in Prague in winter (UTC+1)
  startsAt: new Date("2026-12-05T17:00:00Z"),
  endsAt: new Date("2026-12-05T20:30:00Z"),
  address: "Herna Karlín, Křižíkova 52, Praha 8",
  lat: 50.0921,
  lng: 14.4512,
  url: "https://hobbyhub.example/akce/e1",
  summary: "Deskové hry · HobbyHub",
}

const linesOf = (ics: string) => ics.replace(/\r\n /g, "").split("\r\n")

describe("calendar export (PO-05)", () => {
  it("writes times in UTC with a Z", () => {
    expect(formatUtc(new Date("2026-12-05T17:00:00.000Z"))).toBe("20261205T170000Z")
    // summer time: 18:00 in Prague is 16:00 UTC
    expect(formatUtc(new Date("2026-07-01T18:00:00+02:00"))).toBe("20260701T160000Z")
  })

  it("escapes text values per RFC 5545", () => {
    expect(escapeText("a\\b; c, d\ne\r\nf")).toBe("a\\\\b\\; c\\, d\\ne\\nf")
  })

  it("folds at 75 octets, never inside a character", () => {
    const line = `SUMMARY:${"ř".repeat(80)}`
    const folded = foldLine(line)
    const parts = folded.split("\r\n")

    expect(parts.length).toBeGreaterThan(1)
    expect(octets(parts[0]!)).toBeLessThanOrEqual(75)
    for (const part of parts.slice(1)) {
      expect(part.startsWith(" ")).toBe(true)
      expect(octets(part)).toBeLessThanOrEqual(75)
    }
    // unfolding gives the line back, every „ř“ whole
    expect(folded.replace(/\r\n /g, "")).toBe(line)
    expect(foldLine("SUMMARY:krátce")).toBe("SUMMARY:krátce")
  })

  it("builds one VEVENT with the event's time, place and the way back", () => {
    const ics = buildIcs(event, new Date("2026-11-29T10:00:00Z"))
    const lines = linesOf(ics)

    expect(ics.endsWith("\r\n")).toBe(true)
    expect(ics.split("\r\n").every((line) => octets(line) <= 75)).toBe(true)
    expect(lines).toEqual(
      expect.arrayContaining([
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "BEGIN:VEVENT",
        "UID:event-e1@hobbyhub.example",
        "DTSTAMP:20261129T100000Z",
        "DTSTART:20261205T170000Z",
        "DTEND:20261205T203000Z",
        "SUMMARY:Deskovky\\; po práci\\, s pizzou",
        "LOCATION:Herna Karlín\\, Křižíkova 52\\, Praha 8",
        "GEO:50.092100;14.451200",
        "URL:https://hobbyhub.example/akce/e1",
        "DESCRIPTION:Deskové hry · HobbyHub\\nhttps://hobbyhub.example/akce/e1",
        "END:VEVENT",
        "END:VCALENDAR",
      ]),
    )
  })

  it("an event without an end lasts two hours; one past midnight keeps its next-day end", () => {
    expect(linesOf(buildIcs({ ...event, endsAt: null }))).toContain("DTEND:20261205T190000Z")
    const overnight = buildIcs({ ...event, endsAt: new Date("2026-12-06T01:00:00Z") })
    expect(linesOf(overnight)).toContain("DTEND:20261206T010000Z")
  })

  it("links to Google Calendar's new event, filled in", () => {
    const url = new URL(googleCalendarUrl(event))

    expect(url.origin + url.pathname).toBe("https://calendar.google.com/calendar/render")
    expect(url.searchParams.get("action")).toBe("TEMPLATE")
    expect(url.searchParams.get("text")).toBe(event.title)
    expect(url.searchParams.get("dates")).toBe("20261205T170000Z/20261205T203000Z")
    expect(url.searchParams.get("location")).toBe(event.address)
    expect(url.searchParams.get("details")).toContain(event.url)
  })

  it("names the file after the title, without diacritics", () => {
    expect(icsFileName("Deskovky po práci!")).toBe("deskovky-po-praci.ics")
    expect(icsFileName("???")).toBe("akce.ics")
  })
})
