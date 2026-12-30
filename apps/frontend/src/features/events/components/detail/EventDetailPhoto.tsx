import { ActivityPhoto } from "@/components/ActivityPhoto/ActivityPhoto"
import { DateTile } from "@/components/DateTile/DateTile"
import { photoOf } from "@/lib/image"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import { eventDateParts } from "@/features/events/lib/formatEvent"

/** The organizer's image or the activity's photo, with the date tile on it. */
export function EventDetailPhoto({ event }: { event: EventDetail }) {
  const date = eventDateParts(event.startsAt)
  return (
    <ActivityPhoto
      slug={event.activity.slug}
      photo={photoOf(event)}
      // a poster carries its programme: the organizer's own image opens whole (QA-A194)
      fullLabel={event.imageKey ? `Obrázek akce ${event.title}` : undefined}
    >
      <DateTile
        weekday={date.weekday}
        day={date.day}
        time={date.time}
        size="l"
        className="absolute bottom-4 left-4"
      />
    </ActivityPhoto>
  )
}
