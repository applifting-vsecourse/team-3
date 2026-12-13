import { ROUTES } from "@/app/routes"
import { HomeSection } from "@/components/HomeSection/HomeSection"
import { cn } from "@/lib/utils"

import type { MyEvent } from "@/features/events/api/eventSchemas"
import { EventCard } from "@/features/events/components/card/EventCard"
import { useAttendingEvents } from "@/features/events/hooks/useMyEvents"
import { nextEventDay, nextEventWhen } from "@/features/events/lib/homeCopy"

/** A phone has two, desktop a row of three (Figma A-01p, A-01pd). */
const SHOWN = 3
const SHOWN_ON_PHONE = 2

/**
 * „Tvoje nejbližší akce“ on the signed-in landing page (N42, Figma A-01p / A-01pd): the next
 * events one goes to or waits to be approved for, soonest first, each under its day. Only when
 * there are some — and while they load or when they fail, nothing: „Moje akce“ is one tap away.
 */
export function NextEvents({ viewerId, now = new Date() }: { viewerId: string; now?: Date }) {
  const { sections } = useAttendingEvents(viewerId)
  const events = sections ? nextEvents([...sections.approved, ...sections.pending]) : []
  if (events.length === 0) return null

  return (
    <HomeSection
      heading={{ before: "Tvoje ", keyword: "nejbližší", after: " akce" }}
      more={{ label: "Všechny moje akce", link: { to: ROUTES.myEvents } }}
    >
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-3 md:gap-6">
        {events.map((event, index) => (
          <li
            key={event.id}
            className={cn("flex flex-col gap-2", index >= SHOWN_ON_PHONE && "max-md:hidden")}
          >
            <p className="text-sm">
              <span className="font-semibold">{nextEventDay(event.startsAt)}</span>{" "}
              <span className="text-muted-foreground">· {nextEventWhen(event.startsAt, now)}</span>
            </p>
            <EventCard
              // the card says „Jdu“ / „Čeká na schválení“ from the viewer's role (N43)
              event={{ ...event, viewerRole: event.myParticipation }}
              variant="row"
              titleAs="h3"
            />
          </li>
        ))}
      </ul>
    </HomeSection>
  )
}

/** The soonest few of them; the API sends each list soonest first, together they need sorting. */
export const nextEvents = (events: MyEvent[]): MyEvent[] =>
  [...events].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()).slice(0, SHOWN)
