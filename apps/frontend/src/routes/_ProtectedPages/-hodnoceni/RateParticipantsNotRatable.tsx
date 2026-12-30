import { Link } from "@tanstack/react-router"
import { Info } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import {
  type ParticipantRatings,
  type ParticipantRatingsRefusal,
} from "@/features/events/api/ratingSchemas"
import { PastEventCard } from "@/features/events/components/card/PastEventCard"
import { MANAGEMENT_ANCHORS } from "@/features/events/lib/manageEvent"
import { NOT_RATABLE } from "@/features/events/lib/ratingRefusal"

export function RateParticipantsNotRatable({
  event,
  data,
  refusal,
}: {
  event: EventDetail
  data: ParticipantRatings
  refusal: ParticipantRatingsRefusal
}) {
  const { title, body } = NOT_RATABLE[refusal]
  const rated = data.participants.filter((participant) => participant.rating !== null).length
  return (
    <div className="flex flex-col gap-6 md:max-w-xl">
      {/* the past event's card would say it took place (review #322) */}
      {refusal === "EVENT_NOT_ENDED" ? null : (
        <PastEventCard
          event={event}
          isLinked={false}
        />
      )}
      <Alert variant="neutral">
        <Info />
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription>
          <p>
            {body}
            {rated > 0 ? ` Hodnocení má ${rated} z ${data.participants.length} účastníků.` : null}
          </p>
          <p className="pt-1">
            <Link
              to={ROUTES.eventDetail}
              params={{ eventId: event.id }}
              hash={MANAGEMENT_ANCHORS.section}
              className="font-medium underline underline-offset-4"
            >
              Zpět na akci
            </Link>
          </p>
        </AlertDescription>
      </Alert>
    </div>
  )
}
