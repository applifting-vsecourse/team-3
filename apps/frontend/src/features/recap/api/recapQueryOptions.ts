import { queryOptions } from "@tanstack/react-query"

import { api } from "@/lib/api-client"

import { recapPeriodsSchema, recapSchema } from "./recapSchemas"

// private data: keyed by its owner, so nobody else gets it from the cache
export const recapKeys = {
  all: () => ["recaps"] as const,
  periods: (viewerId: string) => [...recapKeys.all(), "periods", viewerId] as const,
  one: (viewerId: string, period: string) =>
    [...recapKeys.all(), "one", viewerId, period] as const,
}

export const recapPeriodsQueryOptions = (viewerId: string) =>
  queryOptions({
    queryKey: recapKeys.periods(viewerId),
    queryFn: async () => recapPeriodsSchema.parse(await api.get("recaps").json()),
  })

/**
 * One recap. The month is over, only its tips change: kept for as long as the story is open, so
 * a tip just joined doesn't vanish from under the finger. A refusal (no such month, a year
 * without Plus) won't change by asking again.
 */
export const recapQueryOptions = (viewerId: string, period: string) =>
  queryOptions({
    queryKey: recapKeys.one(viewerId, period),
    queryFn: async () =>
      recapSchema.parse(await api.get(`recaps/${encodeURIComponent(period)}`).json()),
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  })
