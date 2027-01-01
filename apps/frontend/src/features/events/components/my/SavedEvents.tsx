import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { EmptyState } from "@/components/EmptyState/EmptyState"
import { Button } from "@/components/ui/button"

import { CardSave } from "@/features/events/components/card/CardSave"
import { EventCard } from "@/features/events/components/card/EventCard"
import { PastEventCard } from "@/features/events/components/card/PastEventCard"
import { useSavedEvents } from "@/features/events/hooks/useMyEvents"
import {
  attendingNumbers,
  attendingRowLead,
  savedSections,
  savedStatus,
} from "@/features/events/lib/myEvents"

import { MyEventsError } from "./MyEventsError"
import { MyEventsLoading } from "./MyEventsLoading"
import { MyEventsSection } from "./MyEventsSection"

/**
 * Uložené (PO-07, #546): the events I saved for later, soonest first — a bookmark, not a place.
 * A card opens the detail, where the event can be joined or taken out of Uložené. Past and
 * cancelled ones stay below, the latest first, on the past card (#80, decided 7. 12., Figma C-08).
 */
export function SavedEvents({ viewerId, now = new Date() }: { viewerId: string; now?: Date }) {
  const { events, isPending, error, retry } = useSavedEvents(viewerId)
  if (error) return <MyEventsError onRetry={retry} />
  if (isPending || !events) return <MyEventsLoading />
  if (events.length === 0) {
    return (
      // Hlas aplikace: what would be here, and how it gets here
      <EmptyState
        title="Zatím nemáš nic uloženého"
        action={
          <Button
            asChild
            variant="outline"
            className="min-h-11"
          >
            <Link to={ROUTES.events}>Projít akce</Link>
          </Button>
        }
      >
        Akci, o které přemýšlíš, si ulož ikonou záložky na kartě nebo na detailu. Místo tím
        nezabereš.
      </EmptyState>
    )
  }
  const { ahead, gone } = savedSections(events, now)
  return (
    <div className="flex flex-col gap-6">
      {ahead.length > 0 ? (
        <MyEventsSection title={`Uložené (${ahead.length})`}>
          {ahead.map((event) => {
            const status = savedStatus(event, now)
            return (
              <li key={event.id}>
                <CardSave event={event}>
                  {(save) => (
                    <EventCard
                      event={event}
                      variant="responsive"
                      isGroupShown
                      status={status}
                      // a badge about the user leaves „chybí N“ to the line (DESIGN.md)
                      numbers={status ? attendingNumbers(event, now) : undefined}
                      rowLead={status ? attendingRowLead(event, now) : undefined}
                      titleAs="h3"
                      save={save}
                    />
                  )}
                </CardSave>
              </li>
            )
          })}
        </MyEventsSection>
      ) : null}
      {/* Figma C-08: the Proběhlá řádek card as in Proběhlé, without a rating – a bookmark
          isn't a visit, there is nothing to rate */}
      {gone.length > 0 ? (
        <MyEventsSection title={`Proběhlé a zrušené (${gone.length})`}>
          {gone.map((event) => (
            <li key={event.id}>
              <CardSave event={event}>
                {(save) => (
                  <PastEventCard
                    event={event}
                    now={now}
                    save={save}
                  />
                )}
              </CardSave>
            </li>
          ))}
        </MyEventsSection>
      ) : null}
    </div>
  )
}
