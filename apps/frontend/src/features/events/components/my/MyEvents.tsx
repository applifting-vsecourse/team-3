import { useId, type ReactNode } from "react"
import { Link } from "@tanstack/react-router"
import { RefreshCw } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

import type { MyEvent } from "@/features/events/api/eventSchemas"
import { CardSave } from "@/features/events/components/card/CardSave"
import { EventCard } from "@/features/events/components/card/EventCard"
import { PastEventCard } from "@/features/events/components/card/PastEventCard"
import { EventCardSkeleton } from "@/features/events/components/list/EventList"
import {
  useAttendingEvents,
  useGroupsEvents,
  useOrganizingEvents,
  usePastEvents,
  useSavedEvents,
} from "@/features/events/hooks/useMyEvents"
import {
  attendingNumbers,
  attendingRowLead,
  attendingStatus,
  organizingNumbers,
  organizingRowTail,
  organizingStatus,
  savedSections,
  savedStatus,
  waitlistNote,
} from "@/features/events/lib/myEvents"
import { canRateEvent, canRateParticipants } from "@/features/events/lib/rating"

// Figma C-01d, C-02d: three columns on a wide desktop like Moje skupiny, one on mobile
// grid-cols-1 = minmax(0, 1fr): a long title truncates instead of widening the page on mobile
const GRID = "grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3"

/**
 * Přihlášen (Figma C-01): sections, each soonest first — requests
 * waiting for approval on top, then the places I have, then the events of my
 * groups I don't go to yet (#304), then cancelled events (#183). A card opens
 * the detail, where the request can be withdrawn, the place given up, or —
 * from my groups — a place asked for.
 */
export function AttendingEvents({ viewerId }: { viewerId: string }) {
  const { sections, isPending, error, retry } = useAttendingEvents(viewerId)
  // a section on its own: while it loads or when it fails, the rest of the tab stays
  const groupsEvents = useGroupsEvents(viewerId)
  // one card in one place: waiting for a place, it is under „Čekám na místo“ (QA-A240)
  const waitingIds = new Set(sections?.waitlisted.map(({ id }) => id))
  const fromGroups = (groupsEvents.events ?? []).filter(({ id }) => !waitingIds.has(id))
  if (error) return <MyEventsError onRetry={retry} />
  if (isPending || !sections) return <MyEventsLoading />

  const { pending, approved, waitlisted, cancelled } = sections
  return (
    <div className="flex flex-col gap-6">
      {/* nothing to go to, even when cancelled events are left below (#183) */}
      {pending.length + approved.length + waitlisted.length === 0 ? (
        // Hlas aplikace: where people are missing is where to go next
        <MyEventsEmpty>
          <p>Zatím nejdeš na žádnou akci. Mrkni, komu v okolí chybí lidé.</p>
          <Button
            asChild
            variant="outline"
          >
            <Link
              to={ROUTES.events}
              // where people are missing, in one's locality; the chip names it „Chybí lidé“ though
              // the filter no longer offers it (#305). One goes nowhere yet, so no pick is needed
              // to leave out one's events (QA-03)
              search={{ obsazenost: "chybi" }}
            >
              Projít akce
            </Link>
          </Button>
        </MyEventsEmpty>
      ) : null}
      {pending.length > 0 ? (
        <AttendingSection
          title={`Čeká na schválení (${pending.length})`}
          events={pending}
        />
      ) : null}
      {approved.length > 0 ? (
        <AttendingSection
          title={`Potvrzené (${approved.length})`}
          events={approved}
        />
      ) : null}
      {waitlisted.length > 0 ? (
        <AttendingSection
          title={`Čekám na místo (${waitlisted.length})`}
          // PO-08 (#547): first come, first served – and „plné“ only while they are (review #550)
          note={waitlistNote(waitlisted)}
          events={waitlisted}
        />
      ) : null}
      {groupsEvents.error ? (
        // not „nothing in my groups“: say it failed, in the section's place (review #318)
        <MyEventsError
          title="Akce z mých skupin se nepodařilo načíst"
          onRetry={groupsEvents.retry}
        />
      ) : fromGroups.length > 0 ? (
        <EventsSection
          title={`Z mých skupin (${fromGroups.length})`}
          // Figma C-01: they aren't mine yet, and the badge is the occupancy, not „Jdu“
          note="Na tyhle akce zatím nejdeš. Jsou ze skupin, kde jsi členem – přihlásíš se na detailu akce."
        >
          {fromGroups.map((event) => (
            <li key={event.id}>
              <EventCard
                event={event}
                variant="responsive"
                isGroupShown
                titleAs="h3"
              />
            </li>
          ))}
        </EventsSection>
      ) : null}
      {cancelled.length > 0 ? (
        <AttendingSection
          title={`Zrušené (${cancelled.length})`}
          events={cancelled}
        />
      ) : null}
    </div>
  )
}

function AttendingSection({
  title,
  note,
  events,
}: {
  title: string
  note?: string
  events: MyEvent[]
}) {
  return (
    <EventsSection
      title={title}
      note={note}
    >
      {events.map((event) => (
        <li key={event.id}>
          <EventCard
            event={event}
            variant="responsive"
            isGroupShown
            status={attendingStatus(event)}
            numbers={attendingNumbers(event)}
            rowLead={attendingRowLead(event)}
            titleAs="h3"
          />
        </li>
      ))}
    </EventsSection>
  )
}

/** A section of cards under its heading, Figma Display/Feature („Potvrzené (5)“, C-01, C-01d). */
function EventsSection({
  title,
  note,
  children,
}: {
  title: string
  /** One line under the heading, e.g. why Z mých skupin is here. */
  note?: string
  children: ReactNode
}) {
  const headingId = useId()
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3 md:gap-4"
    >
      <h2
        id={headingId}
        className="type-feature"
      >
        {title}
      </h2>
      {note ? <p className="-mt-1 text-sm text-muted-foreground md:-mt-2">{note}</p> : null}
      <ul className={GRID}>{children}</ul>
    </section>
  )
}

/** The cards' places while a tab loads — also while the page picks its tab (#188). */
export function MyEventsLoading() {
  return (
    <div
      className={GRID}
      aria-busy
      aria-label="Načítám akce"
    >
      {[0, 1, 2].map((i) => (
        <EventCardSkeleton
          key={i}
          variant="responsive"
        />
      ))}
    </div>
  )
}

function MyEventsError({
  title = "Akce se nepodařilo načíst",
  onRetry,
}: {
  title?: string
  onRetry: () => void
}) {
  return (
    <Alert variant="destructive">
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="flex items-center justify-between gap-3">
        <span>Zkontroluj připojení a zkus to znovu.</span>
        <Button
          variant="outline"
          size="sm"
          onClick={onRetry}
        >
          <RefreshCw className="size-4" />
          Zkusit znovu
        </Button>
      </AlertDescription>
    </Alert>
  )
}

function MyEventsEmpty({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-4 py-8 text-center text-sm text-muted-foreground">
      {children}
    </div>
  )
}

/**
 * Pořádám (Figma C-02): the events I created and those of the groups I run
 * (#70), soonest first — Nadcházející, then Zrušené (decided 4. 11.). A
 * card opens the event's management; what needs the organizer is the page's
 * „Vyžaduje pozornost“ above (#536), with the groups' requests too. „Založit akci“ is the page's, in both tabs.
 */
export function OrganizingEvents({
  viewerId,
  attention,
}: {
  viewerId: string
  /** „Vyžaduje pozornost“ (#536), shown once the events are in, above them or the empty state. */
  attention?: ReactNode
}) {
  const { events, sections, isPending, error, retry } = useOrganizingEvents(viewerId)

  return (
    <div className="flex flex-col gap-6">
      {events && !error ? attention : null}
      {error ? (
        <MyEventsError onRetry={retry} />
      ) : isPending || !events || !sections ? (
        <MyEventsLoading />
      ) : events.length === 0 ? (
        // Hlas aplikace; „Založit akci“ is right there, in the band or floating
        <MyEventsEmpty>
          <p>Zatím nepořádáš žádnou akci. Stačí název, místo a čas – parta se sejde.</p>
        </MyEventsEmpty>
      ) : (
        <>
          <OrganizingSection
            title="Nadcházející"
            events={sections.upcoming}
          />
          <OrganizingSection
            title="Zrušené"
            events={sections.cancelled}
          />
        </>
      )}
    </div>
  )
}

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
      <MyEventsEmpty>
        <p>Tady uvidíš proběhlé akce, na kterých máš místo nebo které pořádáš.</p>
      </MyEventsEmpty>
    )
  }
  return (
    <EventsSection title={`Proběhlé (${events.length})`}>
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
    </EventsSection>
  )
}

/** A section of Pořádám, left out while empty (C-02); a card opens the event's detail, where its management is (#557). */
function OrganizingSection({ title, events }: { title: string; events: MyEvent[] }) {
  if (events.length === 0) return null
  return (
    <EventsSection title={`${title} (${events.length})`}>
      {events.map((event) => (
        <li key={event.id}>
          <EventCard
            event={event}
            variant="responsive"
            isGroupShown
            status={organizingStatus(event)}
            numbers={organizingNumbers(event)}
            rowTail={organizingRowTail(event)}
            titleAs="h3"
          />
        </li>
      ))}
    </EventsSection>
  )
}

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
      <MyEventsEmpty>
        <p>
          Zatím nemáš nic uloženého. Akci, o které přemýšlíš, si ulož ikonou záložky na kartě nebo
          na detailu – místo tím nezabereš.
        </p>
        <Button
          asChild
          variant="outline"
        >
          <Link to={ROUTES.events}>Projít akce</Link>
        </Button>
      </MyEventsEmpty>
    )
  }
  const { ahead, gone } = savedSections(events, now)
  return (
    <div className="flex flex-col gap-6">
      {ahead.length > 0 ? (
        <EventsSection title={`Uložené (${ahead.length})`}>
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
        </EventsSection>
      ) : null}
      {/* Figma C-08: the Proběhlá řádek card as in Proběhlé, without a rating – a bookmark
          isn't a visit, there is nothing to rate */}
      {gone.length > 0 ? (
        <EventsSection title={`Proběhlé a zrušené (${gone.length})`}>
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
        </EventsSection>
      ) : null}
    </div>
  )
}
