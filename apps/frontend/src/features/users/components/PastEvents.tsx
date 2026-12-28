import type { ReactNode } from "react"

import type { PublicOrganizedEvent } from "@/features/users/api/publicProfile"

type PastEventsProps = {
  events: PublicOrganizedEvent[]
  renderEvent: (event: PublicOrganizedEvent) => ReactNode
}

/** The public events they went to. */
export function PastEvents({ events, renderEvent }: PastEventsProps) {
  return (
    <section
      className="flex flex-col gap-4"
      aria-labelledby="past-events"
    >
      <h2
        id="past-events"
        className="type-feature"
      >
        <span className="highlight-keyword">Navštívené</span> akce
      </h2>
      {events.length ? (
        <ul className="grid grid-cols-1 gap-3">
          {events.map((event) => (
            <li key={event.id}>{renderEvent(event)}</li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">Zatím žádná proběhlá veřejná akce.</p>
      )}
    </section>
  )
}
