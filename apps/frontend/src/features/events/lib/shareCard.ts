import { inSentence } from "@/lib/inSentence"
import {
  freeSpotsLabel,
  missingLabel,
  occupancyCount,
  occupancyState,
  type Occupancy,
  type OccupancyState,
} from "@/lib/occupancy"

import { formatEventTime, placeName } from "@/features/events/lib/formatEvent"

/** What the share image of an event needs to know (the detail and the management have it). */
export type ShareableEvent = Occupancy & {
  id: string
  title: string
  startsAt: Date
  endsAt: Date | null
  address: string
  activity: { slug: string; name: string }
  locality: { name: string }
  imageKey?: string | null
}

/** The lines of the share image, top to bottom, and how full the event is (the pill's colour). */
export type ShareCardText = {
  activity: string
  title: string
  when: string
  place: string
  occupancy: string
  occupancyState: OccupancyState
  appName: string
  /** The link without its scheme: „hobbyhub.cz/akce/abc“. */
  shortUrl: string
}

/**
 * How full the event is on the image, the count first (Strava's stat line): „3 z 8 · chybí 1“,
 * „5 z 12 · 7 volných míst“, „8 z 8 · plno“. Built from `occupancy.ts`, as every occupancy is.
 */
export function shareOccupancy(occupancy: Occupancy): string {
  const count = occupancyCount(occupancy)
  switch (occupancyState(occupancy)) {
    case "missing":
      return `${count} · ${missingLabel(occupancy.missingToMin)}`
    case "free":
      return `${count} · ${inSentence(freeSpotsLabel(occupancy.freeSpots))}`
    case "full":
      return `${count} · plno`
  }
}

/** The link as the image prints it: no scheme, no trailing slash. */
export const shortUrl = (url: string): string => {
  const { host, pathname } = new URL(url)
  return `${host}${pathname}`.replace(/\/$/, "")
}

/** The text of the share image (DESIGN.md › Share sheet) — pure, so the canvas only draws it. */
export function shareCardText(event: ShareableEvent, url: string): ShareCardText {
  const place = placeName(event.address)
  return {
    activity: event.activity.name,
    title: event.title,
    when: formatEventTime(event.startsAt, event.endsAt),
    place: place === event.locality.name ? place : `${place} · ${event.locality.name}`,
    occupancy: shareOccupancy(event),
    occupancyState: occupancyState(event),
    appName: "HobbyHub",
    shortUrl: shortUrl(url),
  }
}

/** The message sent with the link (WhatsApp, e-mail, the phone's share sheet). */
export const shareMessage = (text: Pick<ShareCardText, "title" | "when" | "place">): string =>
  `${text.title} – ${inSentence(text.when)}, ${text.place}. Přidáš se?`

/**
 * Breaks `text` into at most `maxLines` lines no wider than `maxWidth` by whole words, as
 * `measure` (the canvas's `measureText`) counts width; the last line ends with „…“ when the
 * text doesn't fit. A word wider than a line stays whole on its own line (the canvas clips it).
 */
export function wrapLines(
  text: string,
  maxWidth: number,
  measure: (line: string) => number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let current = ""
  for (const [index, word] of words.entries()) {
    const candidate = current ? `${current} ${word}` : word
    if (!current || measure(candidate) <= maxWidth) {
      current = candidate
      continue
    }
    if (lines.length === maxLines - 1) {
      lines.push(ellipsize(current, words.slice(index), maxWidth, measure))
      return lines
    }
    lines.push(current)
    current = word
  }
  if (current) lines.push(current)
  return lines
}

/** The last line with as much of the rest as fits, and „…“. */
function ellipsize(
  line: string,
  rest: string[],
  maxWidth: number,
  measure: (line: string) => number,
): string {
  let result = line
  for (const word of rest) {
    if (measure(`${result} ${word}…`) > maxWidth) break
    result = `${result} ${word}`
  }
  while (result.includes(" ") && measure(`${result}…`) > maxWidth) {
    result = result.slice(0, result.lastIndexOf(" "))
  }
  return `${result}…`
}

/** „hobbyhub-volejbal-na-pankraci-pribeh.png“ — readable in Downloads, no diacritics. */
export function shareImageFileName(title: string, kindLabel: string): string {
  const slug = `${title} ${kindLabel}`
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
  return `hobbyhub-${slug}.png`
}
