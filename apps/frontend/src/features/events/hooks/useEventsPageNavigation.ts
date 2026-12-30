import { useNavigate } from "@tanstack/react-router"

import type { MapArea } from "@/components/map/mapGeometry"
import type { LocalityState } from "@/hooks/useLocality"

import {
  pickPatch,
  pickSearch,
  toOblast,
  type EventsSearch,
  type Okoli,
  type QuickPick,
} from "@/features/events/lib/eventsSearch"

type Options = {
  urlSearch: EventsSearch
  /** One moment for the page: the picks' dates don't shift while it is open. */
  now: Date
  shownLocality: LocalityState
  /** Any change closes the map preview, or Praha → Brno → Praha would open it again by itself. */
  closePreview: () => void
}

/**
 * The filters of /akce change the URL with `replace`: changing a filter shouldn't fill the back
 * button with filter states.
 */
export function useEventsPageNavigation({ urlSearch, now, shownLocality, closePreview }: Options) {
  const navigate = useNavigate({ from: "/akce" })
  const go = (next: (prev: EventsSearch) => EventsSearch) => {
    closePreview()
    void navigate({ search: next, replace: true })
  }

  // A filter only, nothing remembered. A locality replaces the searched area (and the other way
  // round); changing a filter the quick pick set leaves the pick, its okolí stays out of the URL
  const setSearch = (patch: Partial<EventsSearch>) => {
    const withArea = patch.lokalita !== undefined ? { ...patch, oblast: undefined } : patch
    const withPick = pickPatch(urlSearch, withArea, now)
    go((prev) => ({ ...prev, ...withPick }))
  }
  // a pick in „Rychlé filtry“: the locality and okolí stay, the other filters give way to it
  const selectPick = (pick: QuickPick | undefined) => go(() => pickSearch(pick, urlSearch, now))
  // a pick in the locality chip: remembered in this browser, with its okolí
  const pickLocality = (lokalita: string, okoli?: Okoli) => {
    shownLocality.pick(lokalita)
    setSearch({ lokalita, okoli })
  }
  // also the remembered locality: back to the visitor's default; with a pick back to the pick
  // as it was chosen
  const clearFilters = () => {
    shownLocality.forget()
    go(() => (urlSearch.vyber ? pickSearch(urlSearch.vyber, {}, now) : {}))
  }
  // „Zrušit výběr“ in the locality panel: back to the default, the other filters stay
  const clearLocality = () => {
    shownLocality.forget()
    go((prev) => ({ ...prev, lokalita: undefined, oblast: undefined, okoli: undefined }))
  }
  const searchArea = (area: MapArea) => go((prev) => ({ ...prev, oblast: toOblast(area) }))

  return { setSearch, selectPick, pickLocality, clearFilters, clearLocality, searchArea }
}
