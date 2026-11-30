import { inSentence } from "@/lib/inSentence"
import {
  missingLabel,
  occupancyCount,
  occupancyState,
  type Occupancy,
  type OccupancyState,
} from "@/lib/occupancy"

import { formatEventDay, formatEventStart, placeName } from "@/features/events/lib/formatEvent"

/** What the share images of an event need to know (the detail and the management have it). */
export type ShareableEvent = Occupancy & {
  id: string
  title: string
  startsAt: Date
  endsAt: Date | null
  address: string
  lat: number
  lng: number
  activity: { slug: string; name: string; category: { icon: string } }
  locality: { name: string }
  imageKey?: string | null
  /** `members`: only the group's members see the detail (B-055) — and so the images. */
  visibility?: "public" | "private" | "members"
  group?: { name: string } | null
}

/** The big date tile of the story (DateTile's parts, with the month: a story outlives the week). */
export type ShareDateTile = { weekday: string; date: string; time: string }

/**
 * The lines of the share images, top to bottom. A members-only event says only what its link
 * shows to someone outside the group (A-05i): the activity, that it is for members, the group —
 * so `when`, `date`, `occupancy` are null there and the images leave them out.
 */
export type ShareCardText = {
  isMembersOnly: boolean
  activity: string
  /** The category's icon (ActivityTile's key): „ball“, „route“… */
  activityIcon: string
  title: string
  /** „Ne 6. 12. · 18:00“ */
  when: string | null
  date: ShareDateTile | null
  /** „Hala Pankrác · Praha 4“; the group's name for a members-only event. */
  place: string | null
  /** „8 z 12 · koná se“, „3 z 8 · chybí 2“ */
  occupancy: string | null
  occupancyState: OccupancyState | null
  appName: string
  /** The link without its scheme: „hobbyhub.cz/akce/abc“. */
  shortUrl: string
}

/** A label over a big value — Strava's stat (Distance / Elev Gain / Time). */
export type ShareStat = { label: string; value: string }

export const MEMBERS_ONLY_TITLE = "Akce jen pro členy skupiny"

/** Only the group's members see the detail, so the images show no more than its link does. */
export const isMembersOnly = (event: Pick<ShareableEvent, "visibility">): boolean =>
  event.visibility === "members"

/**
 * How full the event is on the image, the count first (Strava's stat line): „3 z 8 · chybí 1“
 * below the minimum, „8 z 12 · koná se“ once it is reached, „8 z 8 · plno“. From `occupancy.ts`,
 * as every occupancy is.
 */
export function shareOccupancy(occupancy: Occupancy): string {
  const count = occupancyCount(occupancy)
  switch (occupancyState(occupancy)) {
    case "missing":
      return `${count} · ${missingLabel(occupancy.missingToMin)}`
    case "free":
      return `${count} · koná se`
    case "full":
      return `${count} · plno`
  }
}

/** The link as the image prints it: no scheme, no trailing slash. */
export const shortUrl = (url: string): string => {
  const { host, pathname } = new URL(url)
  return `${host}${pathname}`.replace(/\/$/, "")
}

/** „Ne 6. 12. · 18:00“ → the tile's „Ne“ / „6. 12.“ / „18:00“. */
export function shareDateTile(startsAt: Date): ShareDateTile {
  const day = formatEventDay(startsAt)
  const space = day.indexOf(" ")
  const time = formatEventStart(startsAt).split(" · ").at(-1) ?? ""
  return { weekday: day.slice(0, space), date: day.slice(space + 1), time }
}

/** The text of the share images (DESIGN.md › Share sheet) — pure, so the canvas only draws it. */
export function shareCardText(event: ShareableEvent, url: string): ShareCardText {
  const common = {
    activity: event.activity.name,
    activityIcon: event.activity.category.icon,
    appName: "HobbyHub",
    shortUrl: shortUrl(url),
  }
  if (isMembersOnly(event)) {
    return {
      ...common,
      isMembersOnly: true,
      title: MEMBERS_ONLY_TITLE,
      when: null,
      date: null,
      place: event.group?.name ?? null,
      occupancy: null,
      occupancyState: null,
    }
  }
  const place = placeName(event.address)
  return {
    ...common,
    isMembersOnly: false,
    title: event.title,
    when: formatEventStart(event.startsAt),
    date: shareDateTile(event.startsAt),
    place: place === event.locality.name ? place : `${place} · ${event.locality.name}`,
    occupancy: shareOccupancy(event),
    occupancyState: occupancyState(event),
  }
}

/** The sticker's stats and the card's row: „Kdy“, „Kde“, „Parta“ — or just „Skupina“. */
export function shareStats(text: ShareCardText): ShareStat[] {
  if (text.isMembersOnly) return text.place ? [{ label: "Skupina", value: text.place }] : []
  const stats: (ShareStat | null)[] = [
    text.when ? { label: "Kdy", value: text.when } : null,
    text.place ? { label: "Kde", value: text.place } : null,
    text.occupancy ? { label: "Parta", value: text.occupancy } : null,
  ]
  return stats.filter((stat): stat is ShareStat => stat !== null)
}

/** The message sent with the link (WhatsApp, Messenger, SMS, e-mail, the system's sheet). */
export function shareMessage(text: ShareCardText): string {
  if (text.isMembersOnly) {
    return `${text.title}${text.place ? ` ${text.place}` : ""}. Přidáš se?`
  }
  return `${text.title} – ${inSentence(text.when ?? "")}, ${text.place ?? ""}. Přidáš se?`
}

/** What a screen reader hears for an image: its name and every line it shows. */
export function shareImageAlt(label: string, text: ShareCardText): string {
  const lines = [text.activity, text.title, text.when, text.place, text.occupancy, text.shortUrl]
  return `${label}: ${lines.filter(Boolean).join(", ")}`
}

/**
 * Breaks `text` into at most `maxLines` lines no wider than `maxWidth` by whole words, as
 * `measure` (the canvas's `measureText`) counts width; the last line ends with „…“ when the
 * text doesn't fit. A word wider than a line stays whole on its own line (the canvas squeezes it).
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

/** „hobbyhub-volejbal-na-pankraci-nalepka.png“ — readable in Downloads, no diacritics. */
export function shareImageFileName(title: string, kindLabel: string): string {
  const slug = `${title} ${kindLabel}`
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
  return `hobbyhub-${slug}.png`
}
