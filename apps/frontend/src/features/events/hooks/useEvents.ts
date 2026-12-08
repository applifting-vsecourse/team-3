import { createContext, useContext, useMemo } from "react"
import { useInfiniteQuery, useQuery } from "@tanstack/react-query"

import { useCatalog } from "@/hooks/useCatalog"

import {
  eventPagesQueryOptions,
  eventsQueryOptions,
} from "@/features/events/api/eventsQueryOptions"
import {
  nearestFilters,
  toEventFilters,
  type EventsSearch,
} from "@/features/events/lib/eventsSearch"

/**
 * Who is looking (the session's user id, null for a visitor), set by /akce: a quick pick's
 * personal parts differ per user, so it is part of every events query key (#250). The
 * events feature can't read the session itself (features don't import each other).
 */
export const EventsViewerContext = createContext<string | null>(null)

/**
 * Events for the given URL filters. The list and a filter panel's
 * „Zobrazit N akcí“ preview both use it, so they share the cache.
 * `isEnabled: false` (a closed panel) fetches nothing.
 */
export function useEvents(search: EventsSearch, { isEnabled = true } = {}) {
  const { catalog, queries } = useCatalog()
  const viewerId = useContext(EventsViewerContext)
  const eventsQuery = useQuery(
    eventsQueryOptions(
      catalog && isEnabled ? { ...toEventFilters(search, catalog), viewerId } : undefined,
    ),
  )
  const all = [...queries, eventsQuery]
  return {
    events: eventsQuery.data,
    /** The shown events belong to the previous filters while the new ones load. */
    isPlaceholderData: eventsQuery.isPlaceholderData,
    catalog,
    isPending: all.some((query) => query.isPending),
    error: all.find((query) => query.error)?.error ?? undefined,
    // Only what failed: a working catalog doesn't need to be fetched again.
    retry: () => {
      for (const query of all) if (query.error) void query.refetch()
    },
  }
}

/**
 * The /akce list: the same events as `useEvents`, and further pages on demand (#374).
 */
export function useEventPages(search: EventsSearch, { isEnabled = true } = {}) {
  const { catalog, queries } = useCatalog()
  const viewerId = useContext(EventsViewerContext)
  const query = useInfiniteQuery(
    eventPagesQueryOptions(
      catalog && isEnabled ? { ...toEventFilters(search, catalog), viewerId } : undefined,
    ),
  )
  const pages = query.data?.pages
  // once each, where it came first: an event topped or more popular meanwhile could come on two
  // pages, and a topped one keeps its place and its mark on top (QA-A080)
  const events = useMemo(() => pages && firstOfEach(pages.flatMap((p) => p.events)), [pages])
  // a failed next page keeps the list; its error and retry are under it
  const listError = query.isFetchNextPageError ? null : query.error
  return {
    events,
    /** The shown events belong to the previous filters while the new ones load. */
    isPlaceholderData: query.isPlaceholderData,
    catalog,
    isPending: query.isPending || queries.some((q) => q.isPending),
    error: queries.find((q) => q.error)?.error ?? listError ?? undefined,
    retry: () => {
      for (const q of queries) if (q.error) void q.refetch()
      if (query.error) void query.refetch()
    },
    // the previous filters' pages have no next one to offer
    hasMore: !query.isPlaceholderData && query.hasNextPage,
    isLoadingMore: query.isFetchingNextPage,
    hasLoadMoreFailed: query.isFetchNextPageError,
    loadMore: () => void query.fetchNextPage(),
  }
}

/** How many of the nearest events an empty list shows (#299). */
export const NEAREST_COUNT = 5

/**
 * The events nearest to the locality's centre with the other filters, for an empty list (#299):
 * `events` undefined while they load (or for a filter change, until the new ones are there),
 * empty when they failed — the empty state then stays as it was, with its own ways on.
 * `isAvailable` false where nothing is „nearest“ (Celé Česko, a map area) — then nothing loads.
 */
export function useNearestEvents(search: EventsSearch, { isEnabled = true } = {}) {
  const { catalog } = useCatalog()
  const viewerId = useContext(EventsViewerContext)
  const filters = catalog ? nearestFilters(search, catalog, NEAREST_COUNT) : undefined
  const query = useQuery(
    eventsQueryOptions(filters && isEnabled ? { ...filters, viewerId } : undefined),
  )
  return {
    isAvailable: filters !== undefined,
    events:
      !filters || !isEnabled
        ? undefined
        : query.isError
          ? []
          : query.isPlaceholderData
            ? undefined
            : query.data,
  }
}

/** Each event once, where it came first. */
export function firstOfEach<T extends { id: string }>(events: T[]): T[] {
  const seen = new Set<string>()
  return events.filter(({ id }) => {
    if (seen.has(id)) return false
    seen.add(id)
    return true
  })
}
