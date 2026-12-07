import type { QueryClient } from "@tanstack/react-query"

import { EVENTS_ROOT, GROUPS_ROOT } from "@/lib/query-roots"

/**
 * The event and group lists carry the viewer's own tags (Pořádám, Jdu, Jsi členem — QA-05,
 * QA-06) but are keyed by their filters only. On signing in or out they are dropped, so the
 * next person never sees the previous one's tags, not even while the lists refetch (review
 * #523). The keys are the events' and groups' `all()`, from `query-roots`: `lib` can't import features.
 */
export function dropViewerScopedLists(queryClient: QueryClient): void {
  queryClient.removeQueries({ queryKey: EVENTS_ROOT })
  queryClient.removeQueries({ queryKey: GROUPS_ROOT })
}
