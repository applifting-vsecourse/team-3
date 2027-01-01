import { type ReactNode } from "react"

import { EmptyState } from "@/components/EmptyState/EmptyState"

import { useOrganizingEvents } from "@/features/events/hooks/useMyEvents"

import { MyEventsError } from "./MyEventsError"
import { MyEventsLoading } from "./MyEventsLoading"
import { OrganizingSection } from "./OrganizingSection"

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
        <EmptyState title="Zatím nepořádáš žádnou akci">
          Stačí název, místo a čas – parta se sejde.
        </EmptyState>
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
