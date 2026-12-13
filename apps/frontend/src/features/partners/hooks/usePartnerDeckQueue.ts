import { useEffect, useMemo } from "react"
import { useInfiniteQuery } from "@tanstack/react-query"

import { partnerDeckQueryOptions } from "@/features/partners/api/partnersQueryOptions"
import type { PartnerRadius } from "@/features/partners/api/partnersSchemas"
import { deckQueue, PREFETCH_WHEN_LEFT, type DeckState } from "@/features/partners/lib/partnerDeck"

/** The people still to go through, loaded page by page ahead of the user. */
export function usePartnerDeckQueue(viewerId: string, radiusKm: PartnerRadius, state: DeckState) {
  const query = useInfiniteQuery(partnerDeckQueryOptions(viewerId, radiusKm))
  const pages = query.data?.pages
  const items = useMemo(() => pages?.flatMap((page) => page.items) ?? [], [pages])
  const queue = deckQueue(items, state)

  // the next page while five cards are left, so nobody waits between cards
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query
  useEffect(() => {
    if (queue.length <= PREFETCH_WHEN_LEFT && hasNextPage && !isFetchingNextPage) {
      void fetchNextPage()
    }
  }, [queue.length, hasNextPage, isFetchingNextPage, fetchNextPage])

  return { query, firstPage: pages?.[0], queue, current: queue[0] }
}
