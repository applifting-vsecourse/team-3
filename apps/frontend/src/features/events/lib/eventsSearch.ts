import { z } from "zod"

import type { MapArea } from "@/components/map/mapGeometry"
import {
  catalogSearchShape,
  hasCatalogFilters,
  toCatalogFilters,
  type Catalog,
} from "@/lib/catalog/catalogSearch"
import { ALL_LOCALITIES_SLUG } from "@/lib/catalog/localityOptions"

import type { EventFilters } from "@/features/events/api/eventSchemas"
import { isoDay, weekendDays } from "@/features/events/lib/homeCopy"

const DAY = /^\d{4}-\d{2}-\d{2}$/
/** A day of the calendar, not only its shape: 2026-02-30 is dropped as the API would refuse it (QA-A152). */
const isRealDay = (value: string): boolean => {
  const [year, month, day] = value.split("-").map(Number) as [number, number, number]
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  )
}
const daySchema = z.string().regex(DAY).refine(isRealDay)
// ?oblast=west,south,east,north — the map's area after „Hledat v této oblasti“ (#56).
// The same shape and limits as the API's `bbox` (backend domain/bounding-box.ts): keep them in step.
const NUMBER = String.raw`-?\d{1,3}(?:\.\d{1,8})?`
const AREA = new RegExp(`^${NUMBER},${NUMBER},${NUMBER},${NUMBER}$`)

/**
 * ?obsazenost= values; Czech in the URL like the other filters, English in the API. The bar offers
 * only „volna“, the toggle „Jen s volným místem“ (#305, Q9); „chybi“ stays for the quick pick
 * „Tady chybíš“, empty Moje akce and links shared before.
 */
export const OCCUPANCY = ["volna", "chybi"] as const
export type Occupancy = (typeof OCCUPANCY)[number]
const CAPACITY_OF = { volna: "free", chybi: "missing" } as const

/** ?okoli= km around the chosen locality's centre (#57, Figma A-02gd); none = just the locality. */
export const RADII = ["10", "25", "50"] as const
export type Radius = (typeof RADII)[number]

/**
 * ?okoli=vse (#327): all of Czechia, nearest to the locality's centre first, with the distances —
 * where „Zobrazit všechny“ of a widened landing page leads when its nearest events lie past the
 * widest okolí. Not a chip of the panel; „Jen obec“ or another okolí leaves it.
 */
export const WHOLE_COUNTRY = "vse"
export const OKOLI = [...RADII, WHOLE_COUNTRY] as const
export type Okoli = (typeof OKOLI)[number]

/** The okolí in words: „+10 km“, „celé Česko“. */
export const okoliLabel = (okoli: string): string =>
  okoli === WHOLE_COUNTRY ? "celé Česko" : `+${okoli} km`

/**
 * ?vyber= — the quick picks in the band of /akce (#250, Figma A-02d; DESIGN.md › Quick picks).
 * None is „Všechny akce“: the locality, with okolí when it is on.
 */
export const PICKS = [
  "tady-chybis",
  "tento-vikend",
  "podle-zajmu",
  "kousek-od-tebe",
  "od-hodnocenych",
] as const
export type QuickPick = (typeof PICKS)[number]

/** ?termin=probehle — Proběhlé (#61, Figma A-02h): the events that are over instead of a range. */
export const PAST_TERM = "probehle"
/** The picks as „Rychlé filtry“ and the landing page's tabs name them (DESIGN.md › Quick picks). */
export const PICK_LABELS: Record<QuickPick, string> = {
  "tady-chybis": "Tady chybíš",
  "tento-vikend": "Tento víkend",
  "podle-zajmu": "Podle tvých zájmů",
  "kousek-od-tebe": "Kousek od tebe",
  "od-hodnocenych": "Od dobře hodnocených",
}

/**
 * What a pick shows, as the sentence under the band of /akce says it (QA-01, QA-17): the same
 * rules as the landing page's sections, so a tab of one name explains why its list differs.
 */
export const PICK_DESCRIPTIONS: Record<QuickPick, string> = {
  "tady-chybis": "Chybí jim lidi do minima.",
  "tento-vikend": "Jen akce o nejbližším víkendu.",
  "podle-zajmu": "Aktivity z tvého profilu a z akcí, na které chodíš.",
  "kousek-od-tebe": "Nejbližší ke středu lokality.",
  "od-hodnocenych":
    "Pořádají je lidi a skupiny s průměrem aspoň 4,5 z nejméně 3 hodnocení. Na kartě je vidět průměr i počet hodnocení.",
}

/** Only a signed-in viewer goes to events: this pick leaves those out (PICK_FLAGS › notJoined). */
export const PICK_DESCRIPTION_SIGNED_IN: Partial<Record<QuickPick, string>> = {
  "tady-chybis": "Akce, na které už jdeš, tu nejsou.",
}

/** ?razeni= (#57, Figma A-02j); without it soonest first, or nearest first with okolí. */
export const SORTS = ["termin", "vzdalenost"] as const
export type Sort = (typeof SORTS)[number]

/**
 * Filters of /akce in the URL, so a link can be shared and survives a reload:
 * `?lokalita=praha-8&od=2026-10-24&do=2026-10-25&kategorie=hry&aktivita=volejbal,tenis&obsazenost=chybi`.
 * Slugs, not ids, so the link stays readable. A malformed value is dropped
 * rather than failing the page (`.catch`).
 */
export const eventsSearchSchema = z.object({
  ...catalogSearchShape,
  // Proběhlé replaces the range (Figma A-02c: „ruší rozsah“)
  termin: z.literal(PAST_TERM).optional().catch(undefined),
  od: daySchema.optional().catch(undefined),
  do: daySchema.optional().catch(undefined),
  // volna = not full yet, chybi = still missing people (a subset of volna); see OCCUPANCY
  obsazenost: z.enum(OCCUPANCY).optional().catch(undefined),
  // a hand-edited area the API would refuse (corners swapped, off the Earth) is dropped, not a 400
  oblast: z
    .string()
    .regex(AREA)
    .refine((oblast) => toMapArea(oblast) !== undefined)
    .optional()
    .catch(undefined),
  // the search (#57); an empty one is no search, the API takes 100 characters
  q: z
    .string()
    .trim()
    .max(100)
    .transform((q) => q || undefined)
    .optional()
    .catch(undefined),
  okoli: z.enum(OKOLI).optional().catch(undefined),
  razeni: z.enum(SORTS).optional().catch(undefined),
  vyber: z.enum(PICKS).optional().catch(undefined),
})

export type EventsSearch = z.infer<typeof eventsSearchSchema>

/** Whether the URL has a filter for „Zrušit vše“ to clear; a remembered locality is the page's to add (useLocality). */
export const hasActiveFilters = (search: EventsSearch): boolean =>
  hasCatalogFilters(search) ||
  search.termin !== undefined ||
  search.od !== undefined ||
  search.do !== undefined ||
  search.obsazenost !== undefined ||
  search.oblast !== undefined ||
  search.q !== undefined ||
  search.okoli !== undefined

/**
 * Turns the URL's slugs into the API's ids. Slugs the catalog doesn't know
 * (an old link, a typo) are left out instead of matching nothing.
 */
export function toEventFilters(search: EventsSearch, catalog: Catalog): EventFilters {
  // An inverted range in a hand-edited URL would be a 400; keep just the start.
  const dateTo = search.od && search.do && search.do < search.od ? undefined : search.do
  // Proběhlé (#61) instead of a range, and without occupancy, which a past event no longer has
  const isPast = search.termin === PAST_TERM

  const filters = toCatalogFilters(search, catalog)
  const center = localityCenter(search, catalog)
  const isWholeCountry = search.okoli === WHOLE_COUNTRY && center !== undefined
  const radiusKm =
    search.okoli && search.okoli !== WHOLE_COUNTRY && center ? Number(search.okoli) : undefined
  const sort = effectiveSort(search, catalog)
  return {
    ...filters,
    // the area replaces the locality: moving the map from Praha to Brno would otherwise find nothing;
    // okolí replaces it too: „do 10 km od středu Prahy 8“ (Figma A-02gd)
    // and all of Czechia from its centre (#327) leaves it out as well
    localityId: search.oblast || radiusKm || isWholeCountry ? undefined : filters.localityId,
    dateFrom: isPast ? undefined : search.od,
    dateTo: isPast ? undefined : dateTo,
    capacity: isPast ? undefined : search.obsazenost && CAPACITY_OF[search.obsazenost],
    bbox: search.oblast,
    q: search.q,
    // the centre only when something needs it: the circle, the distances of all of Czechia from
    // the locality (#327, soonest first too), or the distance order
    ...(center && (radiusKm || isWholeCountry || sort === "vzdalenost")
      ? { lat: center.lat, lng: center.lng }
      : {}),
    radiusKm,
    sort: sort === "vzdalenost" ? "distance" : undefined,
    // a pick's personal parts are about events still to come; Proběhlé leaves the pick anyway,
    // only a hand-edited URL has both (review #323)
    ...(isPast ? { past: true } : search.vyber ? PICK_FLAGS[search.vyber] : {}),
  }
}

/** What a pick asks GET /api/home/events for besides the filters (#250). */
const PICK_FLAGS: Record<
  QuickPick,
  Partial<Record<"interests" | "wellRated" | "notJoined", true>>
> = {
  // chybí lidé + okolí, without events one already goes to: the same as „Tady chybíš“ on the
  // landing page (QA-01). Figma A-02d added one's interests, so the two tabs of one name showed
  // different events; the interests have their own pick, „Podle tvých zájmů“
  "tady-chybis": { notJoined: true },
  "tento-vikend": {},
  "podle-zajmu": { interests: true },
  "kousek-od-tebe": {},
  "od-hodnocenych": { wellRated: true },
}

// okolí a pick turns on when none is (Figma A-02gd: „Praha 8 · +10 km“)
const DEFAULT_RADIUS: Radius = "10"

/**
 * The filters a pick sets (Figma A-02d: „Výběr jen nastaví stávající filtry“); its personal
 * parts come with `vyber` itself. `okoli` keeps the one already on.
 */
export function pickPreset(
  pick: QuickPick,
  okoli: Okoli | undefined,
  now: Date,
): Partial<EventsSearch> {
  switch (pick) {
    case "tady-chybis":
      return { obsazenost: "chybi", okoli: okoli ?? DEFAULT_RADIUS }
    case "tento-vikend": {
      const { from, to } = weekendDays(now)
      return { od: isoDay(from), do: isoDay(to) }
    }
    case "kousek-od-tebe":
      return { okoli: okoli ?? DEFAULT_RADIUS }
    case "podle-zajmu":
    case "od-hodnocenych":
      return {}
  }
}

const PICK_FILTER_KEYS = [
  "termin",
  "od",
  "do",
  "kategorie",
  "aktivita",
  "obsazenost",
  "oblast",
  "q",
  "okoli",
] as const

/**
 * The search as it applies: with the okolí the pick turns on by itself when none is set by hand
 * („Tady chybíš“, „Kousek od tebe“: +10 km). That okolí never goes into the URL, which holds only
 * what the visitor chose (#328): so it leaves with the pick, and a hand-set +10 km stays.
 */
export function withPicksOkoli(search: EventsSearch, now: Date): EventsSearch {
  if (!search.vyber || search.okoli !== undefined) return search
  const { okoli } = pickPreset(search.vyber, undefined, now)
  return okoli ? { ...search, okoli } : search
}

/**
 * A pick typed or shared as `?vyber=` alone applies as picking it in „Rychlé filtry“ does: the
 * filters it sets fill in where the URL has none, so the pick's count and the list agree. A pick whose filters were changed
 * has no `vyber` any more (pickPatch), so this only completes a URL, never overrides it. Its okolí
 * stays with withPicksOkoli, out of the URL (#328).
 */
export function withPickFilters(search: EventsSearch, now: Date): EventsSearch {
  if (!search.vyber) return search
  // „Tento víkend“ is always this weekend: a link saved or shared last week lists today's, as its
  // count in „Rychlé filtry“ does (QA-A150). Its days changed by hand would have left the pick (pickPatch).
  if (search.vyber === "tento-vikend") {
    return { ...search, ...pickPreset("tento-vikend", undefined, now) }
  }
  const missing = Object.entries(pickPreset(search.vyber, undefined, now)).filter(
    ([key]) => key !== "okoli" && search[key as keyof EventsSearch] === undefined,
  )
  // the filled ones last: a key the URL has as undefined (an invalid value) must not wipe them
  return missing.length ? { ...search, ...Object.fromEntries(missing) } : search
}

/**
 * The URL a pick leads to: the locality and an okolí set by hand stay, the other filters give way
 * to the pick's. Without a pick „Všechny akce“. The pick's own okolí stays out (withPicksOkoli).
 */
export function pickSearch(
  pick: QuickPick | undefined,
  search: EventsSearch,
  now: Date,
): EventsSearch {
  const base = { lokalita: search.lokalita, okoli: search.okoli }
  return pick ? { ...pickPreset(pick, search.okoli, now), ...base, vyber: pick } : base
}

/**
 * A filter change as the URL takes it under a pick (#328). Changing what the pick set leaves the
 * pick (Figma A-02d) and keeps what it showed: its okolí is written down as the visitor's. Else the
 * pick's own okolí stays out of the URL, also when the locality panel hands it back unchanged.
 */
export function pickPatch(
  search: EventsSearch,
  patch: Partial<EventsSearch>,
  now: Date,
): Partial<EventsSearch> {
  if (!search.vyber) return patch
  const picksOkoli = search.okoli === undefined ? withPicksOkoli(search, now).okoli : undefined
  // only the pick's own okolí is written: an `okoli: undefined` would wipe one set by hand, as
  // `setSearch` spreads the patch over the URL (review #333)
  if (changesPick(search, patch, now)) {
    return { ...(picksOkoli && { okoli: picksOkoli }), ...patch, vyber: undefined }
  }
  return picksOkoli !== undefined && patch.okoli === picksOkoli
    ? { ...patch, okoli: undefined }
    : patch
}

/** Whether a change touches what the pick set; then the pick no longer holds (Figma A-02d). */
export function changesPick(
  search: EventsSearch,
  patch: Partial<EventsSearch>,
  now: Date,
): boolean {
  if (!search.vyber) return false
  // Proběhlé is a view of its own (Figma A-02h): no pick holds there
  if (patch.termin !== undefined) return true
  const preset = pickPreset(search.vyber, search.okoli, now)
  return Object.keys(patch).some(
    (key) =>
      key in preset && patch[key as keyof EventsSearch] !== preset[key as keyof EventsSearch],
  )
}

/**
 * „Všechny akce“ is the active pick in „Rychlé filtry“: no pick and no filter but the locality and its okolí,
 * which hold for every tab (team 4. 11.).
 */
export const isAllEvents = (search: EventsSearch): boolean =>
  !search.vyber && PICK_FILTER_KEYS.every((key) => key === "okoli" || search[key] === undefined)

/** Filters set by hand beyond the pick's: then „Zrušit vše“ has something to clear (#250). */
export function hasFiltersBeyondPick(search: EventsSearch, now: Date): boolean {
  if (!search.vyber) return hasActiveFilters(search)
  const preset = pickPreset(search.vyber, search.okoli, now)
  return PICK_FILTER_KEYS.some((key) => search[key] !== undefined && search[key] !== preset[key])
}

/**
 * The chosen locality's centre, where distances are measured from (#57). None for Celé Česko
 * or a searched map area: then there is no okolí and no distance order (Figma A-02j).
 */
export function localityCenter(
  search: EventsSearch,
  catalog: Catalog,
): { lat: number; lng: number } | undefined {
  if (search.oblast || !search.lokalita || search.lokalita === ALL_LOCALITIES_SLUG) return undefined
  const locality = catalog.localities.find((l) => l.slug === search.lokalita)
  return locality ? { lat: locality.lat, lng: locality.lng } : undefined
}

/**
 * The same filters without the locality and its okolí, nearest to the locality's centre first
 * (#299): what an empty list shows instead of nothing — „V lokalitě … teď nic není, nejbližší
 * akce“. None without a centre (Celé Česko, a searched map area): there is no „nearest“ there.
 * None on Proběhlé either: the API orders the past newest first, not by distance, and the
 * section is about where one can still go.
 */
export function nearestFilters(
  search: EventsSearch,
  catalog: Catalog,
  limit: number,
): EventFilters | undefined {
  const center = localityCenter(search, catalog)
  if (!center || search.termin === PAST_TERM) return undefined
  return {
    ...toEventFilters(search, catalog),
    localityId: undefined,
    radiusKm: undefined,
    lat: center.lat,
    lng: center.lng,
    sort: "distance",
    // only what is shown: the API cuts after ordering by distance (review #321)
    limit,
  }
}

/** The order in effect: as picked, else nearest first with okolí; soonest first without a centre. */
export function effectiveSort(search: EventsSearch, catalog: Catalog): Sort {
  if (!localityCenter(search, catalog)) return "termin"
  return search.razeni ?? (search.okoli ? "vzdalenost" : "termin")
}

/** `?oblast=` as the map's area; undefined without one, with corners out of order or off the Earth. */
export function toMapArea(oblast: string | undefined): MapArea | undefined {
  if (!oblast) return undefined
  const [west, south, east, north] = oblast.split(",").map(Number) as [
    number,
    number,
    number,
    number,
  ]
  const isOnEarth =
    [west, east].every((lng) => lng >= -180 && lng <= 180) &&
    [south, north].every((lat) => lat >= -90 && lat <= 90)
  return isOnEarth && west < east && south < north ? { west, south, east, north } : undefined
}

export const toOblast = (area: MapArea): string =>
  [area.west, area.south, area.east, area.north].join(",")
