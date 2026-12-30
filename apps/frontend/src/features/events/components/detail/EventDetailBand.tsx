import type { ReactNode } from "react"

import { HappeningStamp } from "@/components/HappeningStamp/HappeningStamp"
import { BandActivity } from "@/components/PageBand/BandActivity"
import { PageBand } from "@/components/PageBand/PageBand"
import { occupancyInBand } from "@/lib/occupancy"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import { eventCrumbs } from "@/features/events/lib/eventDetailNav"
import { formatEventStart, placeName } from "@/features/events/lib/formatEvent"

type EventDetailBandProps = {
  event: EventDetail
  isDesktop: boolean
  isOver: boolean
  /** „Upravit akci“ beside the title. */
  editAction?: ReactNode
}

/** The dark green band: the activity, the title and one line with when, where and how full. */
export function EventDetailBand({ event, isDesktop, isOver, editAction }: EventDetailBandProps) {
  const isCancelled = event.status === "cancelled"
  // the minimum is reached, so the event happens (DESIGN.md › Koná se stamp); a past one
  // says „Proběhlo“ instead (Figma A-05h)
  const isHappening = !isCancelled && !isOver && event.missingToMin === 0
  // Figma A-05d, A-05c: „Ne 25. 10. · 18:00 · Tělocvična ZŠ Na Pankráci · Praha 4 · do minima chybí 1“
  const line = [
    formatEventStart(event.startsAt),
    placeName(event.address),
    event.locality.name,
    isCancelled ? "akce je zrušená" : isOver ? null : occupancyInBand(event),
  ]
    .filter(Boolean)
    .join(" · ")
  return (
    <PageBand
      variant="detail"
      breadcrumbs={eventCrumbs(event)}
      title={event.title}
      action={editAction}
      eyebrow={
        <BandActivity
          activity={event.activity}
          listOf="events"
        />
      }
      description={
        <>
          {/* before the line on desktop (A-05c); under the title on a phone (A-05) */}
          {isHappening && isDesktop ? <HappeningStamp className="mr-3 align-middle" /> : null}
          {line}
        </>
      }
    >
      {isHappening && !isDesktop ? <HappeningStamp className="self-start" /> : null}
    </PageBand>
  )
}
