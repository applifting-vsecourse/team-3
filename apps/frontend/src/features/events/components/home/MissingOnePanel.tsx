import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { ActivityTile } from "@/components/ActivityTile/ActivityTile"
import { CapacityBar } from "@/components/CapacityBar/CapacityBar"
import { CardTag } from "@/components/CardTag/CardTag"
import { DateTile } from "@/components/DateTile/DateTile"
import { Button } from "@/components/ui/button"
import { photoOf } from "@/lib/image"
import { cn } from "@/lib/utils"

import type { PublicEvent } from "@/features/events/api/eventSchemas"
import { eventDateParts, formatEventStart, placeName } from "@/features/events/lib/formatEvent"
import {
  missingNowAction,
  missingNowLabel,
  missingNowSentence,
  startsIn,
} from "@/features/events/lib/homeCopy"

import { MISSING_ONE_PANEL } from "./missingOnePanelClass"
import { MissingOnePanelLabel } from "./MissingOnePanelLabel"

/**
 * The panel „Teď chybí jeden“ in the landing page's band (Figma Panel/Teď chybí jeden, A-01,
 * A-01d; DESIGN.md › Panel): the event closest to taking place — photo with the date tile,
 * the label with the logo, title, place, one sentence with numbers, the capacity bar and an
 * outline „Doplnit partu“ (the band's primary is „Prohlédnout akce“). The title's link covers
 * the panel, as on the event card.
 */
export function MissingOnePanel({ event, now }: { event: PublicEvent; now: Date }) {
  const photo = photoOf(event)
  const date = eventDateParts(event.startsAt)
  return (
    <article
      className={cn(
        MISSING_ONE_PANEL,
        "transition-colors hover:border-on-hero has-[a:focus-visible]:ring-[3px] has-[a:focus-visible]:ring-ring",
      )}
    >
      <div
        aria-hidden
        className="relative h-45 shrink-0 bg-background md:h-60"
      >
        {photo ? (
          <img
            src={photo.src}
            srcSet={photo.srcSet}
            sizes="(min-width: 64rem) 480px, 100vw"
            alt=""
            // at the top of the page
            loading="eager"
            decoding="async"
            className="size-full object-cover contrast-110 saturate-86"
          />
        ) : (
          <ActivityTile
            activity={event.activity}
            className="absolute right-4 bottom-4"
          />
        )}
        <DateTile
          weekday={date.weekday}
          day={date.day}
          time={date.time}
          size="l"
          className="absolute bottom-4 left-4"
        />
      </div>
      <div className="flex flex-col gap-2 px-6 pt-4.5 pb-5.5">
        <MissingOnePanelLabel>
          {missingNowLabel(event.missingToMin)} · {startsIn(event.startsAt, now)}
        </MissingOnePanelLabel>
        <h2 className="type-feature">
          <Link
            to={ROUTES.eventDetail}
            params={{ eventId: event.id }}
            className="outline-none after:absolute after:inset-0 after:rounded-2xl"
          >
            {event.title}
          </Link>
        </h2>
        <time
          dateTime={event.startsAt.toISOString()}
          className="sr-only"
        >
          {formatEventStart(event.startsAt)}
        </time>
        <p className="text-sm text-muted-foreground">
          {placeName(event.address)} · {event.locality.name}
        </p>
        {/* a topped event leads here as the PO decided (#69): said, so a paid place never passes
            for the app's own pick (QA-A389, the EU Omnibus directive) */}
        {event.isPromoted ? (
          <CardTag
            kind="promoted"
            className="w-fit"
          />
        ) : null}
        <p className="text-body">{missingNowSentence(event)}</p>
        <CapacityBar
          variant="compact"
          approvedCount={event.approvedCount}
          offAppCount={event.offAppCount}
          minParticipants={event.minParticipants}
          maxParticipants={event.maxParticipants}
          missingToMin={event.missingToMin}
          freeSpots={event.freeSpots}
          isFull={event.isFull}
        />
        {/* above the title's link, which covers the panel, and leads to the same detail: one
            link for the keyboard and a screen reader, the title's */}
        <Button
          asChild
          variant="outline"
          className="relative mt-2 h-11 self-start"
        >
          <Link
            to={ROUTES.eventDetail}
            params={{ eventId: event.id }}
            tabIndex={-1}
            aria-hidden
          >
            {missingNowAction(event.approvalMode)}
          </Link>
        </Button>
      </div>
    </article>
  )
}
