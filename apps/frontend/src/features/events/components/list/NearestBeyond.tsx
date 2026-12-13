import { useId } from "react"

import type { PublicEvent } from "@/features/events/api/eventSchemas"
import { CardSave } from "@/features/events/components/card/CardSave"
import { EventCard } from "@/features/events/components/card/EventCard"

/** Fewer than this in the list: the nearest events outside it follow (QA-A004). */
export const SHORT_LIST = 5

/**
 * QA-A004: under a short list the nearest events it doesn't hold, by distance — a list of one
 * card is a dead end (Airbnb „Results outside your search“, Booking „Properties just outside“).
 * The same cards as the empty list's „Nejbližší akce“ (#299), with how far each one is.
 */
export function NearestBeyond({
  events,
  shown,
  highlightedId,
  onHighlight,
}: {
  /** The nearest events with the same filters, the list's own ones among them. */
  events: PublicEvent[] | undefined
  /** The ids the list already has. */
  shown: ReadonlySet<string>
  highlightedId?: string
  onHighlight?: (id: string | undefined) => void
}) {
  const headingId = useId()
  const beyond = (events ?? []).filter((event) => !shown.has(event.id))
  if (beyond.length === 0) return null
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3 pt-4"
    >
      <h2
        id={headingId}
        className="type-card-heading"
      >
        Další akce v okolí
      </h2>
      <ul className="flex flex-col gap-3">
        {beyond.map((event) => (
          <li key={event.id}>
            {/* with the bookmark, as the list's own cards (#80) */}
            <CardSave event={event}>
              {(save) => (
                <EventCard
                  event={event}
                  save={save}
                  // under the section's heading (h2), as in „Nejbližší akce“ (review #321)
                  titleAs="h3"
                  // ordered by distance: the cards say how far (DESIGN.md › Okolí)
                  distanceKm={event.distanceKm}
                  isHighlighted={event.id === highlightedId}
                  onMouseEnter={() => onHighlight?.(event.id)}
                  onMouseLeave={() => onHighlight?.(undefined)}
                />
              )}
            </CardSave>
          </li>
        ))}
      </ul>
    </section>
  )
}
