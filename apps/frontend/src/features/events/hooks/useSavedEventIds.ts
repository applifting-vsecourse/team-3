import { skipToken, useQuery } from "@tanstack/react-query"
import { z } from "zod"

import { api } from "@/lib/api-client"

import { eventKeys } from "@/features/events/api/eventsQueryOptions"

const toSet = (ids: string[]) => new Set(ids)

/**
 * The events the viewer saved (#80), for the bookmark on every card: one small list instead of
 * a `saved` in each list of events. Nothing for a visitor.
 */
export function useSavedEventIds(viewerId: string | null) {
  return useQuery({
    queryKey: eventKeys.savedIds(viewerId ?? ""),
    queryFn: viewerId
      ? async () => z.array(z.string()).parse(await api.get("me/events/saved-ids").json())
      : skipToken,
    select: toSet,
  })
}
