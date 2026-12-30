import { Link } from "@tanstack/react-router"
import { Info } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

import { type EventRatingRefusal, type MyEventRating } from "@/features/events/api/ratingSchemas"
import { PastEventCard } from "@/features/events/components/card/PastEventCard"
import { NOT_RATABLE } from "@/features/events/lib/ratingRefusal"

import { RateEventNextStep } from "./RateEventNextStep"

/**
 * Why rating isn't possible now, with what the user gave if anything, and somewhere to go next
 * (DESIGN.md › Copy: always with a next step).
 */
export function RateEventNotRatable({
  data,
  refusal,
}: {
  data: MyEventRating
  refusal: EventRatingRefusal
}) {
  const { title, body } = NOT_RATABLE[refusal]
  const given = data.rating
  return (
    <div className="flex flex-col gap-6 md:max-w-xl">
      {/* before it ends, the past event's card would say how it went (review #322) */}
      {refusal === "EVENT_NOT_ENDED" ? null : (
        <PastEventCard
          event={data.event}
          rating={given ? { kind: "given", stars: given.eventStars } : undefined}
          // the detail: a former member of the group gets a 403 there (review #315)
          isLinked={false}
        />
      )}
      <Alert variant="neutral">
        <Info />
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription>
          <p>
            {body}
            {given
              ? ` Tvoje hodnocení: akce ★ ${given.eventStars}, ${
                  data.event.group ? "skupina" : "organizátor"
                } ★ ${given.organizerStars}.`
              : null}
          </p>
          <RateEventNextStep>
            <Link
              to={ROUTES.events}
              className="font-medium underline underline-offset-4"
            >
              Najdi další akci
            </Link>
          </RateEventNextStep>
        </AlertDescription>
      </Alert>
    </div>
  )
}
