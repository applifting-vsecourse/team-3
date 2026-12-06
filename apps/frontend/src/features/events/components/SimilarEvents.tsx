import { useId } from "react"
import { useQuery } from "@tanstack/react-query"

import { cn } from "@/lib/utils"

import { similarEventsQueryOptions } from "@/features/events/api/eventsQueryOptions"
import { EventCard } from "@/features/events/components/EventCard"

type SimilarEventsProps = {
  eventId: string
  /** The signed-in viewer; a group that blocked them leaves its events out (#63). */
  viewerId: string | null
}

/**
 * „Podobné akce“ (#351, refinement 16. 11. „More events like this“): under the detail, up to four
 * upcoming public events of the same activity, then of the same category, nearest to this event
 * first — the alternative when this one doesn't suit. The cards of the lists, not a new kind.
 * Nothing at all while it loads, when it fails or when there is nothing similar: an extra never
 * shows a skeleton, an error or an empty box under an event.
 */
export function SimilarEvents({ eventId, viewerId }: SimilarEventsProps) {
  const headingId = useId()
  const { data: events } = useQuery(similarEventsQueryOptions(eventId, viewerId))
  if (!events?.length) return null
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3"
    >
      <h2
        id={headingId}
        className="type-card-heading"
      >
        Podobné akce
      </h2>
      <ul
        className={cn(
          "grid grid-cols-1 gap-3 md:gap-6",
          // two cards share the width, three or four are two columns at most, so a fourth is not
          // alone in a row of three (DESIGN.md › Layout: no column stays empty)
          events.length === 1 ? undefined : "md:grid-cols-2",
        )}
      >
        {events.map((event) => (
          <li key={event.id}>
            <EventCard
              event={event}
              variant="responsive"
              titleAs="h3"
            />
          </li>
        ))}
      </ul>
    </section>
  )
}
