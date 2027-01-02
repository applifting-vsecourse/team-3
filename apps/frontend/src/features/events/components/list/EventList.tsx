import type { ReactNode } from "react"
import { Loader2, RefreshCw } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

import type { PublicEvent } from "@/features/events/api/eventSchemas"
import { CardSave } from "@/features/events/components/card/CardSave"
import { EventCard } from "@/features/events/components/card/EventCard"
import { PastEventCard } from "@/features/events/components/card/PastEventCard"
import {
  eventCountLabel,
  eventRatingLabel,
  pastEventCountLabel,
} from "@/features/events/lib/formatEvent"

type EventListProps = {
  events: PublicEvent[]
  isLoading?: boolean
  error?: Error
  onRetry?: () => void
  /** The card under the mouse, so the map can highlight its pin. */
  highlightedId?: string
  onHighlight?: (eventId: string | undefined) => void
  /**
   * The closed mobile panel shows only the first N cards; the rest stay
   * rendered (so the sheet can be dragged up smoothly) but inert. At 0 („map“)
   * an empty list's block is inert too.
   */
  inertAfter?: number
  /**
   * Mobile: „Zrušit filtry“ next to the count, where it shows in every sheet
   * position (on desktop „Zrušit vše“ is in the filter bar). Pass only with an active filter or
   * a quick pick (then labelled „Zrušit rychlý výběr“).
   */
  onClearFilters?: () => void
  /** Its label; „Zrušit rychlý výběr“ when only a quick pick is on. */
  clearFiltersLabel?: string
  /**
   * What an empty list says and offers instead of the plain sentence, e.g.
   * the filters and ways on (/akce). Marks its own `data-peek-end`.
   */
  empty?: ReactNode
  /**
   * A phone's lowered sheet with „Založit akci“ floating over its bottom right corner: the
   * error keeps room under itself, so the sheet peeks high enough for „Zkusit znovu“ to stay
   * clear of that button.
   */
  isUnderFloatingAction?: boolean
  /** Under a list that has events, before „Načíst další“: e.g. the nearest beyond it (QA-A004). */
  after?: ReactNode
  /** „Řadit: …“ beside the count (SortMenu, #57); a plain label without it. */
  sortControl?: ReactNode
  /** With okolí the cards say how far each event is (#57, Figma A-02gd). */
  isDistanceShown?: boolean
  /** Proběhlé (#61, Figma A-02h): past cards with how it ended and the event's rating. */
  isPast?: boolean
  /** More events follow the shown ones (#374); left out where the list has no pages. */
  hasMore?: boolean
  onLoadMore?: () => void
  isLoadingMore?: boolean
  /** The next page failed; the loaded events stay. */
  hasLoadMoreFailed?: boolean
}

export function EventList({
  events,
  isLoading,
  error,
  onRetry,
  highlightedId,
  onHighlight,
  inertAfter,
  onClearFilters,
  clearFiltersLabel = "Zrušit filtry",
  empty,
  after,
  sortControl,
  isDistanceShown = false,
  isPast = false,
  hasMore,
  onLoadMore,
  isLoadingMore = false,
  hasLoadMoreFailed = false,
  isUnderFloatingAction = false,
}: EventListProps) {
  if (error) {
    return (
      // the sheet peeks to this wrapper's end: the floating button is 44 px high, 16 px from
      // the bottom, and the reserve of 64 px leaves the alert above it
      <div
        data-peek-end
        className={isUnderFloatingAction ? "pb-16" : undefined}
      >
        <Alert variant="destructive">
          <AlertTitle>Akce se nepodařilo načíst</AlertTitle>
          <AlertDescription className="flex items-center justify-between gap-3">
            {/* ky's message is a URL and a status code; it stays in the console */}
            <span>Zkontroluj připojení a zkus to znovu.</span>
            {onRetry ? (
              <Button
                variant="outline"
                size="sm"
                onClick={onRetry}
              >
                <RefreshCw className="size-4" />
                Zkusit znovu
              </Button>
            ) : null}
          </AlertDescription>
        </Alert>
      </div>
    )
  }

  if (isLoading) {
    return (
      <div
        className="flex flex-col gap-3"
        aria-busy
        aria-label="Načítám akce"
      >
        {[0, 1, 2, 3].map((i) => (
          <EventCardSkeleton
            key={i}
            isPeekEnd={i === 0}
          />
        ))}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {/* the lowest mobile sheet position („map“) shows just this row */}
      <div
        data-peek-min
        className="flex items-center justify-between gap-3"
      >
        {/* a filter or a search changes the count: said to a screen reader too (QA-A173) */}
        <p
          role="status"
          aria-atomic
          className="flex items-center gap-1 text-sm font-semibold"
        >
          {isPast
            ? pastEventCountLabel(events.length, hasMore)
            : eventCountLabel(events.length, hasMore)}
          {onClearFilters ? (
            <>
              <span
                aria-hidden
                className="font-normal text-muted-foreground md:hidden"
              >
                ·
              </span>
              <Button
                variant="link"
                onClick={onClearFilters}
                // a link-sized label with a full-height tap target
                className="-my-2 h-auto px-1 py-2 font-medium underline md:hidden"
              >
                {clearFiltersLabel}
              </Button>
            </>
          ) : null}
        </p>
        {sortControl ?? (
          <p className="text-xs font-medium text-muted-foreground">Řadit: nejbližší termín</p>
        )}
      </div>

      {events.length === 0 ? (
        // the lowest sheet position („map“) shows just the count row: the rest is out of reach
        <div inert={inertAfter === 0}>
          {empty ?? (
            <p
              data-peek-end
              className="py-8 text-center text-sm text-muted-foreground"
            >
              {isPast
                ? "Pro zvolené filtry tu nejsou žádné proběhlé akce."
                : "Pro zvolené filtry teď nejsou žádné nadcházející akce."}
            </p>
          )}
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {events.map((event, index) => (
            <li
              key={event.id}
              data-peek-end={index === 0 ? "" : undefined}
              inert={inertAfter !== undefined && index >= inertAfter}
            >
              {isPast ? (
                // the past card has no hover of its own: the wrapper marks it as EventCard does
                <div
                  onMouseEnter={() => onHighlight?.(event.id)}
                  onMouseLeave={() => onHighlight?.(undefined)}
                  className={cn("rounded-2xl", event.id === highlightedId && "ring-2 ring-hero")}
                >
                  <CardSave event={event}>
                    {(save) => (
                      <PastEventCard
                        event={event}
                        detail={eventRatingLabel(event.rating)}
                        save={save}
                      />
                    )}
                  </CardSave>
                </div>
              ) : (
                <CardSave event={event}>
                  {(save) => (
                    <EventCard
                      distanceKm={isDistanceShown ? event.distanceKm : undefined}
                      event={event}
                      isHighlighted={event.id === highlightedId}
                      onMouseEnter={() => onHighlight?.(event.id)}
                      onMouseLeave={() => onHighlight?.(undefined)}
                      save={save}
                    />
                  )}
                </CardSave>
              )}
            </li>
          ))}
        </ul>
      )}

      {events.length > 0 && after ? (
        // out of reach in a lowered sheet, like the cards above it
        <div inert={inertAfter !== undefined}>{after}</div>
      ) : null}

      {hasMore && onLoadMore ? (
        // out of reach in a lowered sheet, like the cards above it
        <div
          className="flex flex-col items-center gap-2"
          inert={inertAfter !== undefined}
        >
          {hasLoadMoreFailed && !isLoadingMore ? (
            <p
              role="alert"
              className="text-sm text-destructive"
            >
              Další akce se nepodařilo načíst.
            </p>
          ) : null}
          <Button
            variant="outline"
            onClick={onLoadMore}
            disabled={isLoadingMore}
            className="h-10"
          >
            {isLoadingMore ? <Loader2 className="animate-spin" /> : null}
            {hasLoadMoreFailed ? "Zkusit znovu" : "Načíst další"}
          </Button>
        </div>
      ) : null}
    </div>
  )
}

/** The shape of an EventCard while it loads, row or grid as the card it stands for. */
export function EventCardSkeleton({
  isPeekEnd,
  variant = "row",
}: {
  isPeekEnd?: boolean
  variant?: "row" | "responsive"
}) {
  const isResponsive = variant === "responsive"
  return (
    <div
      data-peek-end={isPeekEnd ? "" : undefined}
      className={cn(
        "flex items-center gap-3 rounded-2xl border border-card-border p-3",
        isResponsive && "md:flex-col md:items-stretch md:gap-0 md:overflow-hidden md:p-0",
      )}
    >
      <Skeleton
        className={cn(
          "size-26 shrink-0 rounded-xl",
          isResponsive && "md:h-50 md:w-full md:rounded-none",
        )}
      />
      <div className={cn("flex flex-1 flex-col gap-2", isResponsive && "md:p-5")}>
        {/* the activity above the title (#348) */}
        <Skeleton className="h-3 w-1/4" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
        <Skeleton className="h-3 w-1/3" />
      </div>
    </div>
  )
}
