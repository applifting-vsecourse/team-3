import type { ReactNode } from "react"

import type { PublicProfile, PublicUpcomingEvent } from "@/features/users/api/publicProfile"

/**
 * „Kam jde“ (#307, Figma B-07f, B-07g): for a friend the nearest few events the API lets the
 * viewer see — never a private one, nor one of someone else's group; for anyone else, a visitor
 * too, one line instead. Not on one's own profile: one's own events are in Moje.
 */
export function UpcomingEvents({
  profile,
  renderUpcomingEvent,
}: {
  profile: PublicProfile
  renderUpcomingEvent: (event: PublicUpcomingEvent) => ReactNode
}) {
  if (profile.friendship === "self") return null
  const events = profile.friendship === "friends" ? (profile.upcomingEvents ?? []) : null
  return (
    <section
      className="flex flex-col gap-4"
      aria-labelledby="upcoming-events"
    >
      <h2
        id="upcoming-events"
        className="type-feature"
      >
        Kam <span className="highlight-keyword">jde</span>
      </h2>
      {events === null ? (
        <p className="text-muted-foreground">Kam chodí, vidí jen přátelé.</p>
      ) : events.length === 0 ? (
        <p className="text-muted-foreground">Zatím nemá žádné nadcházející akce.</p>
      ) : (
        <>
          {/* grid-cols-1 = minmax(0, 1fr): a long title truncates instead of widening the column */}
          <ul className="grid grid-cols-1 gap-3">
            {events.map((event) => (
              <li key={event.id}>{renderUpcomingEvent(event)}</li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">
            Jen akce, které ještě neskončily a jsou přístupné i tobě.
          </p>
        </>
      )}
    </section>
  )
}
