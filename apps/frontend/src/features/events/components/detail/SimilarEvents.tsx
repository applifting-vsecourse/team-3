import { useId } from "react"
import { useQuery } from "@tanstack/react-query"

import { ROUTES } from "@/app/routes"
import { MoreLink } from "@/components/HomeSection/HomeSection"
import { cn } from "@/lib/utils"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import { similarEventsQueryOptions } from "@/features/events/api/eventsQueryOptions"
import { CardSave } from "@/features/events/components/card/CardSave"
import { EventCard } from "@/features/events/components/card/EventCard"
import { similarEventsSearch } from "@/features/events/lib/similarEvents"

type SimilarEventsProps = {
  event: Pick<EventDetail, "id" | "locality" | "activity">
  /** The signed-in viewer: the members-only events of their groups, none of a group that blocked them. */
  viewerId: string | null
}

/**
 * „Podobné akce“ (#351, refinement 16. 11. „More events like this“; Figma A-05v, A-05vd): under
 * „Pořádá“, up to four upcoming events of the same activity, then of the same category, nearest
 * to this event first — the alternative when this one doesn't suit — and the link to the whole
 * list of them in Akce. The lists' row cards, not a new kind. Nothing at all while it loads, when
 * it fails or when there is nothing similar: an extra never shows a skeleton, an error or an
 * empty box under an event.
 */
export function SimilarEvents({ event, viewerId }: SimilarEventsProps) {
  const headingId = useId()
  const { data: events } = useQuery(similarEventsQueryOptions(event.id, viewerId))
  if (!events?.length) return null
  return (
    <section
      aria-labelledby={headingId}
      // the columns follow the detail's main column, not the screen: beside the panel it is
      // narrower than a phone's screen at the desktop breakpoint
      className="@container flex flex-col gap-3"
    >
      <h2
        id={headingId}
        className="type-card-heading"
      >
        Podobné akce
      </h2>
      <ul
        className={cn(
          "grid grid-cols-1 gap-3",
          // two cards side by side once two rows fit (Figma A-05vd: 2 × 2); one card keeps the
          // width (DESIGN.md › Layout: no column stays empty)
          events.length > 1 && "@2xl:grid-cols-2",
        )}
      >
        {events.map((similar) => (
          <li
            key={similar.id}
            className="flex"
          >
            {/* the bookmark as in the lists (#80); the distance from this event, never cut (Figma A-05v) */}
            <CardSave event={similar}>
              {(save) => (
                <EventCard
                  event={similar}
                  variant="row"
                  titleAs="h3"
                  distanceKm={similar.distanceKm}
                  save={save}
                  // the row's cards as tall as each other
                  className="min-w-0 flex-1"
                />
              )}
            </CardSave>
          </li>
        ))}
      </ul>
      <MoreLink
        label="Další podobné akce v Akcích"
        link={{ to: ROUTES.events, search: similarEventsSearch(event) }}
      />
    </section>
  )
}
