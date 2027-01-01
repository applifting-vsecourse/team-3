import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { EmptyState } from "@/components/EmptyState/EmptyState"

import { PastEventCard } from "@/features/events/components/card/PastEventCard"
import { usePastEvents } from "@/features/events/hooks/useMyEvents"
import { canRateEvent, canRateParticipants } from "@/features/events/lib/rating"

import { MyEventsError } from "./MyEventsError"
import { MyEventsLoading } from "./MyEventsLoading"
import { MyEventsSection } from "./MyEventsSection"

/**
 * Proběhlé (Figma C-06, #367): the events that are over where I had an approved place or that I ran (#436), the
 * latest first — the history that was on the profile until #367 — as the past card (Karta
 * akce/Proběhlá řádek): how many came and „tvoje ★ N“ once I rated it (Dáno); „Ohodnotit“ to the
 * rating page (C-03, #66) while it can be rated by the API's rules and I haven't rated it nor had
 * it deleted; „Zrušeno · Akce se nekonala“ for a cancelled one. A card opens the detail, where a
 * rating can still be changed.
 */
export function PastEvents({ viewerId, now = new Date() }: { viewerId: string; now?: Date }) {
  const { events, isPending, error, retry } = usePastEvents(viewerId)
  if (error) return <MyEventsError onRetry={retry} />
  if (isPending || !events) return <MyEventsLoading />
  if (events.length === 0) {
    return (
      <EmptyState title="Zatím tu nic není">
        Tady uvidíš proběhlé akce, na kterých máš místo nebo které pořádáš.
      </EmptyState>
    )
  }
  return (
    <MyEventsSection title={`Proběhlé (${events.length})`}>
      {events.map((event) => (
        <li key={event.id}>
          <PastEventCard
            event={event}
            rating={
              event.myEventStars === null
                ? { kind: "open" }
                : { kind: "given", stars: event.myEventStars }
            }
            rateAction={
              // PO 26. 11.: an event the user ran is here too; they rate its participants
              canRateParticipants(event, viewerId, now) ? (
                <Link
                  to={ROUTES.rateParticipants}
                  params={{ eventId: event.id }}
                  className="underline-offset-4 hover:underline focus-visible:underline"
                  aria-label={`Ohodnotit účastníky akce ${event.title}`}
                >
                  Ohodnotit účastníky
                </Link>
              ) : // a rating moderation deleted can only be restored: the page would refuse (RATING_DELETED)
              canRateEvent(event, viewerId, now) && !event.myRatingDeleted ? (
                <Link
                  to={ROUTES.rateEvent}
                  params={{ eventId: event.id }}
                  // Figma: bold text, no arrow; the underline only says it's a link on hover/focus
                  className="underline-offset-4 hover:underline focus-visible:underline"
                  aria-label={`Ohodnotit akci ${event.title}`}
                >
                  Ohodnotit
                </Link>
              ) : undefined
            }
            nextEvent={event.nextEvent}
            now={now}
          />
        </li>
      ))}
    </MyEventsSection>
  )
}
