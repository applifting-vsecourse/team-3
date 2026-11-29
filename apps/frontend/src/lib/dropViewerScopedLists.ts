import type { QueryClient } from "@tanstack/react-query"

/**
 * The event and group lists carry the viewer's own tags (Pořádám, Jdu, Jsi členem — QA-05,
 * QA-06) but are keyed by their filters only. On signing in or out they are dropped, so the
 * next person never sees the previous one's tags, not even while the lists refetch (review
 * #523). The literal keys are the events' and groups' `all()`: `lib` can't import features.
 */
export function dropViewerScopedLists(queryClient: QueryClient): void {
  queryClient.removeQueries({ queryKey: ["events"] })
  queryClient.removeQueries({ queryKey: ["groups"] })
}
