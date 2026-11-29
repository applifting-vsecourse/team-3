/**
 * „Přidat do kalendáře“ (PO-05): the event as one iCalendar VEVENT (RFC 5545), built in the
 * browser and downloaded, and the same event as a Google Calendar link. No account access:
 * the file and the link carry the title, the time, the place and the way back to the detail,
 * nothing a members-only event keeps to its members (no description, nobody's name).
 */

export type CalendarEvent = {
  id: string
  title: string
  startsAt: Date
  endsAt: Date | null
  address: string
  lat: number
  lng: number
  /** The detail's absolute URL. */
  url: string
  /** A short line, e.g. „Deskové hry · HobbyHub“; the URL is added after it. */
  summary: string
}

/** Without an end the calendar still needs one: two hours, as a usual evening of a hobby. */
export const DEFAULT_DURATION_MS = 2 * 60 * 60 * 1000

export const eventEnd = (event: Pick<CalendarEvent, "startsAt" | "endsAt">): Date =>
  event.endsAt ?? new Date(event.startsAt.getTime() + DEFAULT_DURATION_MS)

/** `20261205T170000Z`: UTC, so no calendar has to know Prague's offset or its summer time. */
export function formatUtc(date: Date): string {
  return date
    .toISOString()
    .replace(/\.\d{3}Z$/, "Z")
    .replace(/[-:]/g, "")
}

/** A TEXT value (RFC 5545 3.3.11): backslash, semicolon, comma and line breaks escaped. */
export function escapeText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n")
}

const encoder = new TextEncoder()

/**
 * Folds a content line at 75 octets (RFC 5545 3.1): each next part starts with a space. Counted
 * in UTF-8 bytes, and never inside a character — „ř“ is two of them.
 */
export function foldLine(line: string): string {
  const parts: string[] = []
  let current = ""
  let size = 0
  // the first line has 75 octets, every next one the leading space and 74
  let limit = 75
  for (const char of line) {
    const bytes = encoder.encode(char).length
    if (size + bytes > limit) {
      parts.push(current)
      current = ""
      size = 0
      limit = 74
    }
    current += char
    size += bytes
  }
  parts.push(current)
  return parts.join("\r\n ")
}

/** The whole .ics file: CRLF line ends, each line folded. */
export function buildIcs(event: CalendarEvent, now: Date = new Date()): string {
  const host = new URL(event.url).host
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//HobbyHub//Akce//CS",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:event-${event.id}@${host}`,
    `DTSTAMP:${formatUtc(now)}`,
    `DTSTART:${formatUtc(event.startsAt)}`,
    `DTEND:${formatUtc(eventEnd(event))}`,
    `SUMMARY:${escapeText(event.title)}`,
    `LOCATION:${escapeText(event.address)}`,
    `GEO:${event.lat.toFixed(6)};${event.lng.toFixed(6)}`,
    `URL:${event.url}`,
    `DESCRIPTION:${escapeText(`${event.summary}\n${event.url}`)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ]
  return lines.map(foldLine).join("\r\n") + "\r\n"
}

/** Google Calendar's „new event“ page, filled in; the user saves it there. */
export function googleCalendarUrl(event: CalendarEvent): string {
  const params = [
    ["action", "TEMPLATE"],
    ["text", event.title],
    ["details", `${event.summary}\n${event.url}`],
    ["location", event.address],
  ]
    .map(([key, value]) => `${key}=${encodeURIComponent(value!)}`)
    .join("&")
  // the slash between the two times stays as it is: that is Google's own format
  return `https://calendar.google.com/calendar/render?${params}&dates=${formatUtc(event.startsAt)}/${formatUtc(eventEnd(event))}`
}

/** „Deskovky po práci“ → `deskovky-po-praci.ics`: no diacritics, nothing a file system minds. */
export function icsFileName(title: string): string {
  const slug = title
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 60)
    .replace(/^-+|-+$/g, "")
  return `${slug || "akce"}.ics`
}

/** Saves the file through a temporary link; the browser asks nothing for a download it started. */
export function downloadIcs(event: CalendarEvent): void {
  const blob = new Blob([buildIcs(event)], { type: "text/calendar;charset=utf-8" })
  const href = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = href
  link.download = icsFileName(event.title)
  document.body.append(link)
  link.click()
  link.remove()
  // after the click has handed the file over
  setTimeout(() => URL.revokeObjectURL(href), 0)
}

/** The event's point in OpenStreetMap, zoomed in on the street (PO-05): the place, not the city. */
export function openStreetMapUrl({ lat, lng }: { lat: number; lng: number }): string {
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`
}
