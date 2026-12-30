import type { ReactNode } from "react"
import { Link } from "@tanstack/react-router"
import { Lock } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { ActivityLine } from "@/components/ActivityLine/ActivityLine"
import { StatusBadge } from "@/components/StatusBadge/StatusBadge"
import { gatheredLabel, missedMinimumLabel, takenCount, wasHeld } from "@/lib/occupancy"
import { cn } from "@/lib/utils"

import type { NextEvent, PublicEvent } from "@/features/events/api/eventSchemas"
import { formatEventDay, isEventOver, placeName } from "@/features/events/lib/formatEvent"

import { EventPhoto } from "./EventPhoto"
import { EventProperties } from "./EventProperties"
import { NextEventLine } from "./NextEventLine"
import { SaveEventToggle, type SaveEventToggleProps } from "./SaveEventToggle"

/**
 * Where the user's rating of a past event stands (Figma Karta akce/Proběhlá řádek): given
 * or still to give (#66). A cancelled event has nothing to rate — its `status` says so.
 */
export type PastRating = { kind: "given"; stars: number } | { kind: "open" }

type PastEventCardProps = {
  /** Only what the card shows, so a profile can send less than a whole event (#179). */
  event: Pick<
    PublicEvent,
    | "id"
    | "title"
    | "startsAt"
    | "endsAt"
    | "address"
    | "activity"
    | "locality"
    | "approvedCount"
    // the people off the app came too (#556): „Sešlo se“ counts them
    | "offAppCount"
    // required, so no caller forgets it: above 0 it didn't take place, „Nekonalo se“ (#61,
    // review #323 — the public profile once sent none and said „Proběhlo“)
    | "missingToMin"
  > & { status?: "published" | "cancelled" | "hidden" }
  /** Ignored for a cancelled event or one that didn't take place. */
  rating?: PastRating
  /** After how many came, e.g. the event's rating on a public profile: „★ 4,5 (3 hodnocení)“ (#179). */
  detail?: string
  /** „Ohodnotit“ for an open rating; the page builds the link (C-03, #66). */
  rateAction?: ReactNode
  titleAs?: "h2" | "h3"
  /**
   * The card opens the event's detail, unless false: the rating page shows the event without
   * it, because a former member of a members-only event's group gets a 403 there (review #315).
   */
  isLinked?: boolean
  /** „Příště“ (#548): the next date after an event the user went to (Moje › Proběhlé). */
  nextEvent?: NextEvent | null
  /** „Jen pro členy“ under the day (QA-13), on the group's page. */
  isMembersOnly?: boolean
  /** The bookmark, from `CardSave` (#80): a saved one can be taken back, nothing else saved. */
  save?: SaveEventToggleProps | null
  now?: Date
}

const NO_BREAK_SPACE = " "

/**
 * A past event in Moje › Proběhlé (#367), on a public profile (#179) and under /akce › Proběhlé
 * (#61): the row card with the photo desaturated and the date tile neutral; instead of the bar,
 * how many came and the rating.
 */
export function PastEventCard({
  event,
  rating,
  rateAction,
  detail,
  titleAs: Title = "h3",
  isLinked = true,
  nextEvent,
  isMembersOnly = false,
  save,
  now = new Date(),
}: PastEventCardProps) {
  // from the event, not the rating: a cancelled event never offers „Ohodnotit“
  const isCancelled = event.status === "cancelled"
  // over and below its minimum: „Nekonalo se“ and why, as its detail says (#61); nothing to
  // rate either. Before it ends it may still fill up (review #322)
  const isNotHeld = !isCancelled && !wasHeld(event) && isEventOver(event, now)
  const where = [placeName(event.address), event.locality.name].join(" · ")
  const attendance = [
    isCancelled
      ? "Akce se nekonala"
      : isNotHeld
        ? missedMinimumLabel(event)
        : rating?.kind === "given"
          ? [gatheredLabel(takenCount(event)), `tvoje ★ ${rating.stars}`]
          : gatheredLabel(takenCount(event)),
    detail,
  ]
    .flat()
    .filter((part): part is string => Boolean(part))
    // a number stays with its words, so the line never breaks „Sešli se / 4 lidé“ or
    // „tvoje ★ / 5“ (#367, #370); the other spaces may break, or „Do minima chybělo 10 lidí“
    // would run out of a 320 px card (review #395)
    .map((part) => part.replace(/(?<=[\d★]) | (?=[\d★(])/g, NO_BREAK_SPACE))
    .join(" · ")

  return (
    // isolate: the bookmark's z-1 stays inside the card, as in EventCard (review #730)
    <article className="relative isolate flex items-center gap-3 rounded-2xl border border-card-border bg-card p-3 text-card-foreground has-[a:focus-visible]:ring-[3px] has-[a:focus-visible]:ring-ring">
      <EventPhoto
        event={event}
        variant="past"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Title className={cn("line-clamp-2 type-row-title", save && "pr-9")}>
          {isLinked ? (
            <Link
              to={ROUTES.eventDetail}
              params={{ eventId: event.id }}
              className="outline-none after:absolute after:inset-0 after:rounded-2xl"
            >
              {event.title}
            </Link>
          ) : (
            event.title
          )}
        </Title>
        {/* the bookmark (#80, Figma Karta akce/Záložka): top right in the content, never on the
            photo; after the title in the DOM, beside the link and not in it. Its negative margins
            let the lines below start beside it, which leave it room on the right */}
        {save ? (
          <SaveEventToggle
            {...save}
            placement="card"
            label={`Uložit akci ${event.title}`}
            className={cn("order-first -mt-2 -mr-2 self-end", "-mb-9")}
          />
        ) : null}
        {/* above the title on screen, after it in the DOM, as on the event card (#348) */}
        <ActivityLine
          activity={event.activity}
          className={cn("order-first", save && "pr-9")}
        />
        {/* the day once, for the eye and a screen reader alike (QA-16) */}
        <p className="truncate text-caption text-muted-foreground">
          <time dateTime={event.startsAt.toISOString()}>{formatEventDay(event.startsAt)}</time>
          {` · ${where}`}
        </p>
        {isMembersOnly ? (
          <EventProperties properties={[{ label: "Jen pro členy", icon: Lock }]} />
        ) : null}
        {/* wraps as whole parts: „Ohodnotit“ beside „Sešli se 4 lidé“ on a phone moves to the
            next line instead of breaking the count in two or cutting it off (#370) */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1">
          <StatusBadge
            status={{ kind: isCancelled ? "cancelled" : isNotHeld ? "not-held" : "past" }}
          />
          <span className="min-w-0 text-caption text-muted-foreground">{attendance}</span>
          {!isCancelled && !isNotHeld && rating?.kind === "open" && rateAction ? (
            // above the card's stretched link, so it stays its own target
            <span className="relative ml-auto shrink-0 text-sm font-semibold">{rateAction}</span>
          ) : null}
        </div>
        <NextEventLine
          nextEvent={nextEvent}
          className="truncate text-caption text-muted-foreground"
        />
      </div>
    </article>
  )
}
