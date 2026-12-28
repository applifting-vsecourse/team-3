import { useQuery } from "@tanstack/react-query"
import { Navigate } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import type { Crumb } from "@/components/Breadcrumbs/Breadcrumbs"
import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { apiErrorCode } from "@/lib/api-client"
import { PAGE_WITH_NAV } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import { eventDetailQueryOptions } from "@/features/events/api/eventsQueryOptions"
import { myEventRatingQueryOptions } from "@/features/events/api/ratingQueryOptions"
import { RateEventForm } from "@/features/events/components/rating/RateEventForm"
import { useRateEvent } from "@/features/events/hooks/useRateEvent"
import { isEventOver } from "@/features/events/lib/formatEvent"
import { ratingBandLine } from "@/features/events/lib/rating"

import { RateEventError } from "./RateEventError"
import { RateEventLoading } from "./RateEventLoading"
import { RateEventNotRatable } from "./RateEventNotRatable"

type RateEventPageProps = {
  eventId: string
  /** The signed-in user; the page sits under the protected layout. */
  viewerId: string
  /** After saving: what else shows the averages (the profiles) refreshes. */
  onSaved?: () => Promise<void>
}

/**
 * /akce/:id/hodnoceni for a participant (Figma C-03, C-03d; B-060, #66). Everything comes from
 * GET /api/events/:id/rating, never from the event's detail: a former member of the group no
 * longer gets the detail of a members-only event, and still rates it. Its organizer has their own
 * page (D-05, /akce/:id/hodnoceni-ucastniku); one who comes here is sent on (403 OWN_EVENT).
 */
export function RateEventPage({ eventId, viewerId, onSaved }: RateEventPageProps) {
  const query = useQuery(myEventRatingQueryOptions(eventId, viewerId))
  const save = useRateEvent(eventId, viewerId, onSaved)
  const data = query.data
  // someone who wasn't there (403) still sees which event it is (#370): its public detail, when
  // they may see it — not a members-only event of a group they aren't in, nor a deleted one
  const isNotParticipant = apiErrorCode(query.error) === "NOT_PARTICIPANT"
  const detail = useQuery({
    ...eventDetailQueryOptions(eventId, viewerId),
    enabled: isNotParticipant,
  })
  const shownEvent = isNotParticipant ? detail.data : undefined

  // the organizer has their own page (D-05): a link from elsewhere still lands right (review #322)
  if (apiErrorCode(query.error) === "OWN_EVENT") {
    return (
      <Navigate
        to={ROUTES.rateParticipants}
        params={{ eventId }}
        replace
      />
    )
  }

  return (
    <>
      <Seo title={data?.rating ? "Upravit hodnocení" : "Ohodnotit akci"} />
      <PageBand
        // #369: an earlier rating is changed, not given again (Figma C-03e)
        title={
          data?.rating ? (
            // #369 (Figma C-03e, C-03ed): the phone's bar says „Upravit“, the desktop band „Uprav“
            <>
              <span className="md:hidden">Upravit hodnocení</span>
              <span className="hidden md:inline">Uprav hodnocení</span>
            </>
          ) : (
            "Ohodnoť akci"
          )
        }
        // Figma C-03d: „Volejbal na Letné · Po 19. 10. · Sportovní areál Letná, Praha 7 · …“
        description={
          data
            ? ratingBandLine(data.event)
            : shownEvent
              ? // before it ends, nobody has „sešlo se“ yet
                isEventOver(shownEvent, new Date())
                ? ratingBandLine(shownEvent)
                : shownEvent.title
              : undefined
        }
        // back where the user came from; with nothing to go back to (the e-mail's link) to the
        // history (#367)
        back={{
          to: ROUTES.myEvents,
          search: { tab: "probehle" },
          fallbackLabel: "Proběhlé akce",
          label: "Proběhlé akce",
        }}
        breadcrumbs={RATE_CRUMBS}
        // a form: on a phone one bar with the arrow and the title (Figma C-03, Header/Sub)
        isCompactOnMobile
      />
      <div className={cn(PAGE_WITH_NAV, "gap-6")}>
        {/* a 403 waits for the event's detail, so its card doesn't jump in above the notice
            once it loads (review #395) */}
        {isNotParticipant && detail.isPending ? (
          <RateEventLoading />
        ) : query.error ? (
          <RateEventError
            error={query.error}
            event={shownEvent}
            retry={() => void query.refetch()}
          />
        ) : !data ? (
          <RateEventLoading />
        ) : data.refusal ? (
          <RateEventNotRatable
            data={data}
            refusal={data.refusal}
          />
        ) : (
          <RateEventForm
            // a new rating from the server (after saving, or another tab) fills the form anew
            key={data.rating?.updatedAt.toISOString() ?? "new"}
            data={data}
            isSaving={save.isPending}
            onSave={save.mutateAsync}
          />
        )}
      </div>
    </>
  )
}

/**
 * Where rating sits (N27, Figma C-03ed, D-05d): Moje › Proběhlé — the page itself is the title
 * under them. Not the event: a former member of its group gets a 403 on its detail (#315).
 */
export const RATE_CRUMBS: Crumb[] = [
  { label: "Moje", to: ROUTES.myEvents },
  { label: "Proběhlé", to: ROUTES.myEvents, search: { tab: "probehle" } },
]
