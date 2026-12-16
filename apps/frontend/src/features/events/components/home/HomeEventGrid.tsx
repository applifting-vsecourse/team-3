import { homeGridColumns } from "@/components/HomeSection/HomeSection"
import { cn } from "@/lib/utils"

import type { PublicEvent } from "@/features/events/api/eventSchemas"
import { CardSave } from "@/features/events/components/card/CardSave"
import { EventCard } from "@/features/events/components/card/EventCard"
import type { SaveEventToggleProps } from "@/features/events/components/card/SaveEventToggle"

/**
 * The events of a landing page section: a column of row cards on a phone, a grid with a
 * column per card on desktop (`homeGridColumns`). A single one is a row card over the width.
 * `hasSave`: the cards' bookmark (#80) – on the home page, not beside sign-in or an invitation.
 */
export function HomeEventGrid({
  events,
  hasSave = false,
}: {
  events: PublicEvent[]
  hasSave?: boolean
}) {
  const isSingle = events.length === 1
  const card = (event: PublicEvent, save: SaveEventToggleProps | null) => (
    <EventCard
      event={event}
      variant={isSingle ? "row" : "responsive"}
      titleAs="h3"
      // only the nearest events of an empty locality have one (#299)
      distanceKm={event.distanceKm}
      save={save}
    />
  )
  return (
    <ul className={cn("grid grid-cols-1 gap-3 md:gap-6", homeGridColumns(events.length))}>
      {events.map((event) => (
        <li key={event.id}>
          {hasSave ? (
            <CardSave event={event}>{(save) => card(event, save)}</CardSave>
          ) : (
            card(event, null)
          )}
        </li>
      ))}
    </ul>
  )
}
