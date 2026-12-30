import type { ReactNode } from "react"

import type { PublicOrganizedEvent } from "@/features/users/api/publicProfile"

type OrganizedEventsProps = {
  events: PublicOrganizedEvent[]
  renderEvent: (event: PublicOrganizedEvent) => ReactNode
}

/** The past public events they organized. */
export function OrganizedEvents({ events, renderEvent }: OrganizedEventsProps) {
  return (
    <section
      className="flex flex-col gap-4"
      aria-labelledby="organized-events"
    >
      <h2
        id="organized-events"
        className="type-feature"
      >
        <span className="highlight-keyword">Pořádané</span> akce
      </h2>
      {/* grid-cols-1 = minmax(0, 1fr): a long title truncates instead of widening the column */}
      <ul className="grid grid-cols-1 gap-3">
        {events.map((event) => (
          <li key={event.id}>{renderEvent(event)}</li>
        ))}
      </ul>
    </section>
  )
}
