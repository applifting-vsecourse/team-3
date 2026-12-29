import type { MyEvent } from "@/features/events/api/eventSchemas"
import { EventCard } from "@/features/events/components/card/EventCard"
import { attendingNumbers, attendingRowLead, attendingStatus } from "@/features/events/lib/myEvents"

import { MyEventsSection } from "./MyEventsSection"

export function AttendingSection({
  title,
  note,
  events,
}: {
  title: string
  note?: string
  events: MyEvent[]
}) {
  return (
    <MyEventsSection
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
    </MyEventsSection>
  )
}
