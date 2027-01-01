import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { EmptyState } from "@/components/EmptyState/EmptyState"
import { Button } from "@/components/ui/button"

import { EventCard } from "@/features/events/components/card/EventCard"
import { useAttendingEvents, useGroupsEvents } from "@/features/events/hooks/useMyEvents"
import { waitlistNote } from "@/features/events/lib/myEvents"

import { AttendingSection } from "./AttendingSection"
import { MyEventsError } from "./MyEventsError"
import { MyEventsLoading } from "./MyEventsLoading"
import { MyEventsSection } from "./MyEventsSection"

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
        <EmptyState
          title="Zatím nejdeš na žádnou akci"
          action={
            <Button
              asChild
              variant="outline"
              className="min-h-11"
            >
              <Link
                to={ROUTES.events}
                // where people are missing, in one's locality; the chip names it „Chybí lidé“ though
                // the filter no longer offers it. One goes nowhere yet, so no pick is needed to
                // leave out one's events
                search={{ obsazenost: "chybi" }}
              >
                Projít akce
              </Link>
            </Button>
          }
        >
          Mrkni, komu v okolí chybí lidé.
        </EmptyState>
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
        <MyEventsSection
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
        </MyEventsSection>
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
