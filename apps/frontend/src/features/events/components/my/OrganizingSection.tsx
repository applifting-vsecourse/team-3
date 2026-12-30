import type { MyEvent } from "@/features/events/api/eventSchemas"
import { EventCard } from "@/features/events/components/card/EventCard"
import {
  organizingNumbers,
  organizingRowTail,
  organizingStatus,
} from "@/features/events/lib/myEvents"

import { MyEventsSection } from "./MyEventsSection"

/** A section of Pořádám, left out while empty (C-02); a card opens the event's detail, where its management is (#557). */
export function OrganizingSection({ title, events }: { title: string; events: MyEvent[] }) {
  if (events.length === 0) return null
  return (
    <MyEventsSection title={`${title} (${events.length})`}>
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
    </MyEventsSection>
  )
}
