import { useId } from "react"
import { useQuery } from "@tanstack/react-query"
import { RefreshCw } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

import type { GroupEvent } from "@/features/events/api/eventSchemas"
import { groupEventsQueryOptions } from "@/features/events/api/eventsQueryOptions"
import { CardSave } from "@/features/events/components/card/CardSave"
import { EventCard } from "@/features/events/components/card/EventCard"
import { PastEventCard } from "@/features/events/components/card/PastEventCard"
import { eventRatingLabel, isEventInProgress } from "@/features/events/lib/formatEvent"

import { EventCardSkeleton } from "./EventList"

type GroupEventsProps = {
  groupId: string
  /** The signed-in viewer; members-only events come only to the group's members. */
  viewerId: string | null | undefined
  /** The viewer's membership status, so joining or leaving loads the events again. */
  membership?: string | null
  /** For tests; an event is going on between its start and its end (or midnight without one). */
  now?: Date
}

/**
 * The group's events on its page (#70, Figma A-08e): „Nadcházející akce
 * skupiny“ soonest first and „Proběhlé akce skupiny“, the latest first, so a
 * member sees what the group has done. Members-only ones say so.
 */
export function GroupEvents({
  groupId,
  viewerId,
  membership = null,
  now = new Date(),
}: GroupEventsProps) {
  const query = useQuery(groupEventsQueryOptions(groupId, viewerId, membership))

  if (query.error) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Akce skupiny se nepodařilo načíst</AlertTitle>
        <AlertDescription className="flex items-center justify-between gap-3">
          <span>Zkontroluj připojení a zkus to znovu.</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void query.refetch()}
          >
            <RefreshCw className="size-4" />
            Zkusit znovu
          </Button>
        </AlertDescription>
      </Alert>
    )
  }

  const events = query.data
  return (
    <>
      <EventsSection
        title="Nadcházející akce skupiny"
        events={events?.upcoming}
        // members-only events are there, just not for this viewer: never „nothing planned“ (QA-A469)
        empty={
          events?.membersOnlyUpcoming
            ? `Skupina má ${membersOnlyLabel(events.membersOnlyUpcoming)} jen pro členy. Uvidíš je, až budeš členem.`
            : "Skupina zatím nemá naplánovanou žádnou akci."
        }
        now={now}
      />
      {/* nothing yet is no news: the section shows once there is history */}
      {events?.past.length ? (
        <EventsSection
          title="Proběhlé akce skupiny"
          events={events.past}
          isPast
          now={now}
        />
      ) : null}
    </>
  )
}

function EventsSection({
  title,
  events,
  empty,
  isPast = false,
  now,
}: {
  title: string
  /** Undefined while loading. */
  events: GroupEvent[] | undefined
  empty?: string
  isPast?: boolean
  now: Date
}) {
  const headingId = useId()
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3"
    >
      <h2
        id={headingId}
        className="text-lg font-semibold tracking-tight"
      >
        {title}
      </h2>
      {events === undefined ? (
        <EventCardSkeleton />
      ) : events.length === 0 ? (
        <p className="text-muted-foreground">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {events.map((event) => (
            <li key={event.id}>
              <CardSave event={event}>
                {(save) =>
                  isPast ? (
                    <PastEventCard
                      event={event}
                      detail={eventRatingLabel(event.rating)}
                      isMembersOnly={event.visibility === "members"}
                      save={save}
                      now={now}
                    />
                  ) : (
                    <EventCard
                      event={event}
                      titleAs="h3"
                      save={save}
                      // still upcoming until it's over (#272): one going on now says so
                      status={isEventInProgress(event, now) ? { kind: "in-progress" } : undefined}
                    />
                  )
                }
              </CardSave>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** „1 akci“, „3 akce“, „5 akcí“ (after „Skupina má“). */
const membersOnlyLabel = (count: number): string =>
  count === 1 ? "1 akci" : count >= 2 && count <= 4 ? `${count} akce` : `${count} akcí`
