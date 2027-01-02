import { Sparkles, TrendingUp } from "lucide-react"

import { DetailRow } from "@/components/DetailRow/DetailRow"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import { formatUntil } from "@/features/events/lib/formatEvent"

/**
 * Until when the event is promoted and topped, for its organizer: the API sends the ends to
 * nobody else. Rows of `EventFacts`.
 */
export function PlacementFacts({
  event,
}: {
  event: Pick<EventDetail, "promotedUntil" | "recommendedUntil">
}) {
  return (
    <>
      {event.recommendedUntil ? (
        <DetailRow
          icon={Sparkles}
          label="Promování"
        >
          <time dateTime={event.recommendedUntil.toISOString()}>
            {formatUntil(event.recommendedUntil)}
          </time>
        </DetailRow>
      ) : null}
      {event.promotedUntil ? (
        <DetailRow
          icon={TrendingUp}
          label="Topování"
        >
          <time dateTime={event.promotedUntil.toISOString()}>
            {formatUntil(event.promotedUntil)}
          </time>
        </DetailRow>
      ) : null}
    </>
  )
}
