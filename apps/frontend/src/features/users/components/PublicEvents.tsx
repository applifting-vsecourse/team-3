import type { ReactNode } from "react"

import type {
  PublicOrganizedEvent,
  PublicProfile,
  PublicUpcomingEvent,
} from "@/features/users/api/publicProfile"

import { OrganizedEvents } from "./OrganizedEvents"
import { OrganizingEvents } from "./OrganizingEvents"
import { PastEvents } from "./PastEvents"
import { UpcomingEvents } from "./UpcomingEvents"

type PublicEventsProps = {
  profile: PublicProfile
  /** Not under an invite's wall, which stands in for Kam jde. */
  hasUpcoming: boolean
  renderUpcomingEvent: (event: PublicUpcomingEvent) => ReactNode
  renderOrganizedEvent: (event: PublicOrganizedEvent) => ReactNode
}

/** „Akce“: two columns on desktop, so no half of the screen stays empty (DESIGN.md › Layout). */
export function PublicEvents({
  profile,
  hasUpcoming,
  renderUpcomingEvent,
  renderOrganizedEvent,
}: PublicEventsProps) {
  return (
    <div className="grid grid-cols-1 gap-12 lg:grid-cols-2 lg:gap-16">
      <div className="flex min-w-0 flex-col gap-12">
        {hasUpcoming ? (
          <UpcomingEvents
            profile={profile}
            renderUpcomingEvent={renderUpcomingEvent}
          />
        ) : null}
        {/* „Pořádá“: the upcoming public events they organize, for anyone (QA, #708) */}
        <OrganizingEvents
          profile={profile}
          renderUpcomingEvent={renderUpcomingEvent}
        />
      </div>
      <div className="flex min-w-0 flex-col gap-12">
        {profile.pastEvents ? (
          <PastEvents
            events={profile.pastEvents}
            renderEvent={renderOrganizedEvent}
          />
        ) : null}
        {profile.organizedEvents.length ? (
          <OrganizedEvents
            events={profile.organizedEvents}
            renderEvent={renderOrganizedEvent}
          />
        ) : null}
      </div>
    </div>
  )
}
