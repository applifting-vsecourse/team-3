import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"
import { apiErrorCode, HTTPError } from "@/lib/api-client"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import { EventCard } from "@/features/events/components/card/EventCard"
import { PastEventCard } from "@/features/events/components/card/PastEventCard"
import { RatingExplained } from "@/features/events/components/rating/RatingExplained"
import { isEventOver } from "@/features/events/lib/formatEvent"

/**
 * 404 (unknown, hidden or deleted), 403 (not approved for it) —
 * each says why, in the API's words, and where to go; anything else can be tried again.
 * A 403 shows the event's card above, when its public detail came (`event`, #370).
 */
export function RateEventError({
  error,
  event,
  retry,
}: {
  error: Error
  event?: EventDetail
  retry: () => void
}) {
  const status = error instanceof HTTPError ? error.response.status : undefined
  const code = apiErrorCode(error)
  if (status === 404) {
    return (
      <RatingExplained title="Akce neexistuje">
        Možná ji organizátor smazal nebo máš špatný odkaz.{" "}
        <Link
          to={ROUTES.events}
          className="font-medium underline underline-offset-4"
        >
          Prohlédni si akce
        </Link>
        .
      </RatingExplained>
    )
  }
  if (code === "NOT_PARTICIPANT") {
    return (
      <div className="flex flex-col gap-6 md:max-w-xl">
        {event ? (
          isEventOver(event, new Date()) ? (
            <PastEventCard event={event} />
          ) : (
            <EventCard
              event={event}
              variant="row"
            />
          )
        ) : null}
        <RatingExplained title="Tuhle akci hodnotit nemůžeš">
          {error.message}{" "}
          <Link
            to={ROUTES.events}
            className="font-medium underline underline-offset-4"
          >
            Najdi akci, na kterou půjdeš
          </Link>
          .
        </RatingExplained>
      </div>
    )
  }
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 py-6"
    >
      <p className="text-sm text-destructive">{error.message}</p>
      <Button
        variant="outline"
        onClick={retry}
      >
        Zkusit znovu
      </Button>
    </div>
  )
}
