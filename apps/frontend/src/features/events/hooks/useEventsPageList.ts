import { useState } from "react"

import { useEventPages, useNearestEvents } from "@/features/events/hooks/useEvents"
import { listExtent, mapFitKey } from "@/features/events/lib/eventsPage"
import type { EventsSearch } from "@/features/events/lib/eventsSearch"

/**
 * The events of /akce: the list, the nearest when it is empty or short, and what the map shows
 * of them. `isEnabled`: nothing for all of Czechia first while the default locality loads.
 */
export function useEventsPageList(search: EventsSearch, isEnabled: boolean) {
  const { events, isPlaceholderData, ...list } = useEventPages(search, { isEnabled })
  const { isListEmpty, isListShort } = listExtent({
    isPending: list.isPending,
    error: list.error,
    events,
    hasMore: list.hasMore,
    termin: search.termin,
  })
  const nearest = useNearestEvents(search, { isEnabled: isListEmpty || isListShort })
  const listedIds = new Set((events ?? []).map((event) => event.id))
  const beyond = isListShort
    ? (nearest.events ?? []).filter((event) => !listedIds.has(event.id))
    : []
  // the map shows what the list shows: the nearest events when the locality has none, or below
  const shownEvents = (isListEmpty ? nearest.events : [...(events ?? []), ...beyond]) ?? []
  const shownFitKey = mapFitKey(search, shownEvents.length, isListEmpty, beyond.length > 0)
  // while the previous filters' events stay on screen, so does their key: the map fits to the
  // new search once its events are there, not to the old pins (React's „storing information
  // from previous renders“)
  const [fitKey, setFitKey] = useState(shownFitKey)
  if (!isPlaceholderData && fitKey !== shownFitKey) setFitKey(shownFitKey)

  return { ...list, events, nearest, isListShort, listedIds, shownEvents, fitKey }
}
