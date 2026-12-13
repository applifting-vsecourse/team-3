import { ALL_LOCALITIES_SLUG } from "@/lib/catalog/localityOptions"

import {
  hasActiveFilters,
  hasFiltersBeyondPick,
  isAllEvents,
  PAST_TERM,
  PICK_DESCRIPTION_SIGNED_IN,
  PICK_DESCRIPTIONS,
  PICK_LABELS,
  PICKS,
  WHOLE_COUNTRY,
  type EventsSearch,
  type QuickPick,
} from "@/features/events/lib/eventsSearch"

/** Fewer than this in the list: the nearest events outside it follow. */
const SHORT_LIST = 5

/** The quick picks in the order of DESIGN.md › Quick picks, „Všechny akce“ first. */
export const PICK_TABS: { pick: QuickPick | undefined; label: string }[] = [
  { pick: undefined, label: "Všechny akce" },
  ...PICKS.map((pick) => ({ pick, label: PICK_LABELS[pick] })),
]

/**
 * The picks this visitor is offered: „Podle tvých zájmů“ needs a signed-in user, „Kousek od
 * tebe“ a centre to measure from (all of Czechia has none).
 */
export const offeredPickTabs = (isSignedIn: boolean, hasCenter: boolean) =>
  PICK_TABS.filter(
    ({ pick }) =>
      (pick !== "podle-zajmu" || isSignedIn) && (pick !== "kousek-od-tebe" || hasCenter),
  )

export function eventsPageTitle(urlSearch: EventsSearch): string {
  if (urlSearch.vyber) {
    return PICK_TABS.find(({ pick }) => pick === urlSearch.vyber)?.label ?? "Akce"
  }
  return isAllEvents(urlSearch) ? "Akce" : "Akce podle tvých filtrů"
}

type ListLoad = {
  isPending: boolean
  error: unknown
  events: readonly unknown[] | undefined
  hasMore: boolean
  termin: EventsSearch["termin"]
}

/**
 * An empty list shows the nearest events instead, and a short one has them under it: never under
 * the past, nor while more can load. Only then are the nearest fetched.
 */
export function listExtent({ isPending, error, events, hasMore, termin }: ListLoad) {
  const isLoaded = !isPending && !error && events !== undefined
  return {
    isListEmpty: isLoaded && events.length === 0,
    isListShort:
      isLoaded &&
      termin !== PAST_TERM &&
      !hasMore &&
      events.length > 0 &&
      events.length < SHORT_LIST,
  }
}

/**
 * The map fits to the search, not to the pins: „Načíst další“ or a refetch leaves a map the user
 * moved alone; the list arriving, the nearest instead of it, or the nearest under it is a new
 * view. Without pins there is no key, so the default locality loading is no new view of an empty
 * map.
 */
export const mapFitKey = (
  search: EventsSearch,
  pinCount: number,
  isNearestInstead: boolean,
  hasNearestUnder: boolean,
): string | undefined =>
  pinCount > 0
    ? [JSON.stringify(search), isNearestInstead ? "nearest" : "list", hasNearestUnder].join("|")
    : undefined

/**
 * The filters to clear. Only a quick pick on: its chips light up too, so the way out of it is
 * „Zrušit rychlý výběr“ to „Všechny akce“; the locality and an okolí set by hand stay.
 */
export function clearState(urlSearch: EventsSearch, now: Date, isLocalityPicked: boolean) {
  const hasOwnFilters =
    (urlSearch.vyber ? hasFiltersBeyondPick(urlSearch, now) : hasActiveFilters(urlSearch)) ||
    isLocalityPicked
  const isPickOnly = Boolean(urlSearch.vyber) && !hasOwnFilters
  return { isPickOnly, canClear: hasOwnFilters || isPickOnly }
}

type LineSource = {
  search: EventsSearch
  /** The chosen locality's name, once the catalog has it. */
  localityName: string | undefined
  hasMapArea: boolean
  sort: "termin" | "vzdalenost"
  isLocalityGuessed: boolean
  /** The quick pick on, when it is offered here. */
  offeredPick: QuickPick | undefined
  isSignedIn: boolean
}

/** The order the cards are in, when the line has to say it. */
function orderPhrase({ search, localityName, sort }: LineSource): string {
  const isPast = search.termin === PAST_TERM
  // all of Czechia from the locality says nearest first only when sorted by distance
  if (search.okoli === WHOLE_COUNTRY && sort === "vzdalenost" && localityName) {
    return `, nejbližší k lokalitě ${localityName} první`
  }
  // Proběhlé with an okolí go nearest first, otherwise newest first
  if (!isPast) return ""
  return sort === "vzdalenost" ? ", nejbližší první" : ", od nejnovější"
}

/**
 * The range the list really covers: an okolí reaches past the locality, so the line says so
 * rather than „v lokalitě X“ alone; all of Czechia from the locality is no okolí.
 */
function placePhrase({ search, localityName }: LineSource): string {
  if (search.okoli === WHOLE_COUNTRY) return "v celém Česku"
  return `v lokalitě ${localityName}${search.okoli ? ` a okolí do ${search.okoli} km` : ""}`
}

/**
 * The line under the title: which events, where, in what order, and what a quick pick adds,
 * so „Tady chybíš“ here and on the landing page read the same. The locality is in the
 * nominative under the title, as the catalog has no locative.
 */
export function eventsPageLine(source: LineSource): string {
  const which = source.search.termin === PAST_TERM ? "Proběhlé" : "Nadcházející"
  const order = orderPhrase(source)
  const scope = source.hasMapArea
    ? `${which} akce ve výřezu mapy${order}.`
    : source.search.lokalita === ALL_LOCALITIES_SLUG
      ? `${which} akce v celém Česku${order}.`
      : source.localityName
        ? `${which} akce ${placePhrase(source)}${order}.${source.isLocalityGuessed ? " Lokalitu odhadujeme podle připojení." : ""}`
        : // the line keeps its place until the catalog names the locality: a no-break space,
          // as a paragraph of a plain space has no height and the band would jump
          "\u00a0"
  const pick = source.offeredPick
  if (!pick) return scope
  const signedIn = source.isSignedIn ? PICK_DESCRIPTION_SIGNED_IN[pick] : undefined
  return `${scope} ${PICK_DESCRIPTIONS[pick]}${signedIn ? ` ${signedIn}` : ""}`
}
