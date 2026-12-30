import type { ReactNode } from "react"

import type { PublicProfile, PublicUpcomingEvent } from "@/features/users/api/publicProfile"

/**
 * „Pořádá“ (QA-A013, Luma „Hosting“, Meetup organizer page): the upcoming public events the
 * person organizes, for everyone — whether to trust an organizer is decided here. A friend
 * already sees them in Kam jde, so only those not there; nothing left, no section.
 */
export function OrganizingEvents({
  profile,
  renderUpcomingEvent,
}: {
  profile: PublicProfile
  renderUpcomingEvent: (event: PublicUpcomingEvent) => ReactNode
}) {
  const inKamJde = new Set(
    profile.friendship === "friends" ? (profile.upcomingEvents ?? []).map((event) => event.id) : [],
  )
  const events = profile.organizingEvents.filter((event) => !inKamJde.has(event.id))
  if (events.length === 0) return null
  return (
    <section
      className="flex flex-col gap-4"
      aria-labelledby="organizing-events"
    >
      <h2
        id="organizing-events"
        className="type-feature"
      >
        <span className="highlight-keyword">Pořádá</span>
      </h2>
      {/* grid-cols-1 = minmax(0, 1fr): a long title truncates instead of widening the column */}
      <ul className="grid grid-cols-1 gap-3">
        {events.map((event) => (
          <li key={event.id}>{renderUpcomingEvent(event)}</li>
        ))}
      </ul>
    </section>
  )
}
