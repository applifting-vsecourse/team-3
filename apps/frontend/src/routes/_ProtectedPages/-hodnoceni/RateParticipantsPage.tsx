import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { apiErrorCode, HTTPError } from "@/lib/api-client"
import { PAGE_WITH_NAV } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import { participantRatingsQueryOptions } from "@/features/events/api/ratingQueryOptions"
import { RatingExplained } from "@/features/events/components/rating/RatingExplained"
import { useEventDetail } from "@/features/events/hooks/useEventDetail"
import { MANAGEMENT_ANCHORS } from "@/features/events/lib/manageEvent"
import { ratingBandLine } from "@/features/events/lib/rating"

import { RATE_CRUMBS } from "./RateEventPage"
import { RateParticipantsError } from "./RateParticipantsError"
import { RateParticipantsForm } from "./RateParticipantsForm"
import { RateParticipantsLoading } from "./RateParticipantsLoading"
import { RateParticipantsNotRatable } from "./RateParticipantsNotRatable"

type RateParticipantsPageProps = {
  eventId: string
  /** The signed-in user; the API refuses anyone but the organizer who created it (NOT_ORGANIZER). */
  viewerId: string
  /** After saving: the participants' public profiles show the ratings. */
  onSaved?: () => Promise<void>
}

/**
 * /akce/:id/hodnoceni-ucastniku for the organizer (Figma D-05, D-05d; B-060, #66), from the
 * event's management; /akce/:id/hodnoceni sends them here. „Všem stejně“ – 5★ to start with and
 * one comment – and each approved participant, who follows it („Jako všichni“) or gets their own
 * stars and comment. One save for the whole list. The event comes from its detail, which its
 * organizer always sees.
 */
export function RateParticipantsPage({ eventId, viewerId, onSaved }: RateParticipantsPageProps) {
  const detail = useEventDetail(eventId, viewerId)
  const query = useQuery(participantRatingsQueryOptions(eventId, viewerId))
  const event = detail.event
  // back to the event's detail, for anyone: the organizer's management is part of it (#557)
  const back = {
    to: ROUTES.eventDetail,
    params: { eventId },
    fallbackLabel: "Detail akce",
    label: "Detail akce",
  } as const

  return (
    <>
      <Seo title="Ohodnotit účastníky" />
      <PageBand
        title="Ohodnoť účastníky"
        // Figma D-05d: „Volejbal na Letné · Po 19. 10. · Sportovní areál Letná, Praha 7 · …“
        description={event ? ratingBandLine(event) : undefined}
        back={back}
        breadcrumbs={RATE_CRUMBS}
        // a form: on a phone one bar with the arrow and the title (Figma D-05, Header/Sub)
        isCompactOnMobile
      />
      <div className={cn(PAGE_WITH_NAV, "gap-6")}>
        {/* by priority (review #322): an answer that explains, then one to try again */}
        {apiErrorCode(query.error) === "NOT_ORGANIZER" ? (
          // the API's message says the same as the title: the way on instead. Said so it is
          // true for anyone who isn't the organizer (#451): the rating page itself says why
          // someone who wasn't there can't rate
          <RatingExplained title="Účastníky hodnotí jen organizátor akce">
            Akci a jejího organizátora hodnotí účastníci.{" "}
            <Link
              to={ROUTES.rateEvent}
              params={{ eventId }}
              className="font-medium underline underline-offset-4"
            >
              Ohodnotit akci
            </Link>
            .
          </RatingExplained>
        ) : detail.isNotFound || isNotFound(query.error) ? (
          <RatingExplained title="Akce neexistuje">
            <Link
              to={ROUTES.events}
              className="font-medium underline underline-offset-4"
            >
              Prohlédni si akce
            </Link>
          </RatingExplained>
        ) : query.error || detail.error ? (
          <RateParticipantsError
            error={query.error ?? detail.error}
            // only what failed is read again
            retry={() => {
              if (query.error) void query.refetch()
              if (detail.error) detail.retry()
            }}
          />
        ) : !query.data || !event ? (
          <RateParticipantsLoading />
        ) : query.data.refusal ? (
          <RateParticipantsNotRatable
            event={event}
            data={query.data}
            refusal={query.data.refusal}
          />
        ) : query.data.participants.length === 0 ? (
          <RatingExplained title="Není koho hodnotit">
            {/* someone in the app came besides the organizer, yet nobody is listed: their
                accounts are gone since, and a deleted account isn't rated (QA-A170) */}
            {event.approvedCount - (event.myParticipation === "approved" ? 1 : 0) > 0
              ? "Ostatní účastníci si mezitím smazali účet."
              : event.offAppCount > 0
                ? "Na akci byli kromě tebe jen lidé mimo aplikaci, ty se nehodnotí."
                : "Na akci kromě tebe nikdo nebyl."}{" "}
            <Link
              to={ROUTES.eventDetail}
              params={{ eventId }}
              hash={MANAGEMENT_ANCHORS.section}
              className="font-medium underline underline-offset-4"
            >
              Zpět na akci
            </Link>
          </RatingExplained>
        ) : (
          <RateParticipantsForm
            event={event}
            data={query.data}
            eventId={eventId}
            viewerId={viewerId}
            onSaved={onSaved}
          />
        )}
      </div>
    </>
  )
}

const isNotFound = (error: Error | null) =>
  error instanceof HTTPError && error.response.status === 404
