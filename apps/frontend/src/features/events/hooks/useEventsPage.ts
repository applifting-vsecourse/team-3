import { useEffect, useMemo, useState } from "react"

import { useLocality } from "@/hooks/useLocality"

import type { PanelSnap } from "@/features/events/components/list/ListPanel"
import { useEventsPageList } from "@/features/events/hooks/useEventsPageList"
import { useEventsPageNavigation } from "@/features/events/hooks/useEventsPageNavigation"
import { useQuickPickOptions } from "@/features/events/hooks/useQuickPickOptions"
import { clearState, eventsPageLine, eventsPageTitle } from "@/features/events/lib/eventsPage"
import {
  effectiveSort,
  localityCenter,
  toMapArea,
  withPickFilters,
  withPicksOkoli,
  type EventsSearch,
} from "@/features/events/lib/eventsSearch"

/**
 * The state of /akce: the filters as shown, the events, and what is open on the screen.
 * `viewerId`: the signed-in user, null for a visitor, undefined while the session loads.
 */
export function useEventsPage(urlSearch: EventsSearch, viewerId: string | null | undefined) {
  // one moment for the page: „Tento víkend“ and the picks' dates don't shift while it is open
  const now = useMemo(() => new Date(), [])
  const shownLocality = useLocality(urlSearch.lokalita, viewerId)
  // the filters as shown: the visitor's default locality when the URL has none, and the okolí a
  // quick pick turns on by itself, which the URL leaves out
  const search = withPicksOkoli(
    withPickFilters({ ...urlSearch, lokalita: shownLocality.slug }, now),
    now,
  )
  const list = useEventsPageList(search, shownLocality.slug !== undefined)
  const [panelSnap, setPanelSnap] = useState<PanelSnap>("peek")
  const [highlightedId, setHighlightedId] = useState<string>()
  // the tapped pin's event; gone with the filters that showed it
  const [selectedId, setSelectedId] = useState<string>()
  const selectedEvent = list.shownEvents.find((event) => event.id === selectedId)
  const closePreview = () => setSelectedId(undefined)
  // Escape closes the preview, like a tap into the map — unless it closed an open panel or
  // menu first (the kit's layers prevent the default of the Escape they handle)
  useEffect(() => {
    if (!selectedEvent) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) setSelectedId(undefined)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [selectedEvent])

  const { catalog } = list
  const locality = catalog?.localities.find((l) => l.slug === search.lokalita)
  // the order and the distances need the chosen locality's centre
  const center = catalog ? localityCenter(search, catalog) : undefined
  const sort = catalog ? effectiveSort(search, catalog) : "termin"
  const isSignedIn = Boolean(viewerId)
  const navigation = useEventsPageNavigation({ urlSearch, now, shownLocality, closePreview })
  const picks = useQuickPickOptions({
    urlSearch,
    lokalita: search.lokalita,
    now,
    isSignedIn,
    hasCenter: Boolean(center),
    localityName: locality?.name,
  })
  const area = toMapArea(search.oblast)
  const { isPickOnly, canClear } = clearState(urlSearch, now, shownLocality.isPicked)
  const line = eventsPageLine({
    search,
    localityName: locality?.name,
    hasMapArea: area !== undefined,
    sort,
    isLocalityGuessed: shownLocality.source === "ip",
    offeredPick: picks.offeredPick,
    isSignedIn,
  })

  const clearAll = isPickOnly ? () => navigation.selectPick(undefined) : navigation.clearFilters
  return {
    isVisitor: viewerId === null,
    shownLocality,
    search,
    list,
    locality,
    center,
    sort,
    area,
    picks,
    navigation,
    panelSnap,
    setPanelSnap,
    highlightedId,
    setHighlightedId,
    selectedEvent,
    setSelectedId,
    title: eventsPageTitle(urlSearch),
    line,
    // with okolí, or ordered by distance: an order the cards don't explain looks random
    isDistanceShown: Boolean(center) && (search.okoli !== undefined || sort === "vzdalenost"),
    clear: canClear ? clearAll : undefined,
    clearLabel: isPickOnly ? "Zrušit rychlý výběr" : undefined,
  }
}
