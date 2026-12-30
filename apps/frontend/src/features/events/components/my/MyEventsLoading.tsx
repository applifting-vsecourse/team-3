import { EventCardSkeleton } from "@/features/events/components/list/EventList"

import { MY_EVENTS_GRID } from "./myEventsGrid"

/** The cards' places while a tab loads — also while the page picks its tab (#188). */
export function MyEventsLoading() {
  return (
    <div
      className={MY_EVENTS_GRID}
      aria-busy
      aria-label="Načítám akce"
    >
      {[0, 1, 2].map((i) => (
        <EventCardSkeleton
          key={i}
          variant="responsive"
        />
      ))}
    </div>
  )
}
