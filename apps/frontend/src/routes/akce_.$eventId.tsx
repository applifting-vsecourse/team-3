import { createFileRoute, useLocation } from "@tanstack/react-router"

import { AppHeader } from "@/app/AppHeader"
import { BackLink } from "@/components/BackLink/BackLink"
import { Seo } from "@/components/Seo"
import { PAGE } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import { useSession } from "@/features/auth/hooks/useSession"
import { redirectFrom } from "@/features/auth/lib/redirect"
import type { EventDetail } from "@/features/events/api/eventSchemas"
import { useRefreshExpiredSession } from "@/features/events/hooks/useRefreshExpiredSession"
import { EVENTS_BACK } from "@/features/events/lib/eventDetailNav"
import { eventStructuredData, structuredDataJson } from "@/features/events/lib/eventStructuredData"
import { isEventNoIndex } from "@/features/events/lib/formatEvent"
import { MembersOnlyEvent } from "@/features/groups/components/profile/MembersOnlyEvent"
import { eventDetailSearchSchema } from "@/features/premium/lib/premiumSearch"

import { EventDetailContent } from "./-akce-detail/EventDetailContent"
import { useDetailUrlIntents } from "./-akce-detail/useDetailUrlIntents"
import { useEventDetailData } from "./-akce-detail/useEventDetailData"
import { useParticipationCallbacks } from "./-akce-detail/useParticipationCallbacks"

// `akce_`: not nested in /akce, whose page has no outlet. Public on purpose:
// a shared link opens straight on the detail, without signing in (US-03).
export const Route = createFileRoute("/akce_/$eventId")({
  component: EventDetailPage,
  // ?topovat=1 opens the organizer's topping dialog (#69), ?propagovat=1 on its promotion tab (#104)
  validateSearch: eventDetailSearchSchema,
})

const eventJsonLd = (event: EventDetail | undefined): string | null => {
  const data = event ? eventStructuredData(event, window.location.origin) : null
  return data ? structuredDataJson(data) : null
}

function EventDetailPage() {
  const { eventId } = Route.useParams()
  const session = useSession()
  // a failed session check counts as a visitor: the detail is public
  const viewerId = session.isPending ? undefined : (session.user?.id ?? null)
  const data = useEventDetailData(eventId, viewerId)
  const { event, isPending, isNotFound, isSignInRequired, membersOnlyGroupId, retry } = data.detail
  const location = useLocation()
  const participation = useParticipationCallbacks(eventId, session.user?.id ?? "")
  const signInFrom = redirectFrom(location)

  useRefreshExpiredSession(viewerId, event)

  const search = Route.useSearch()
  useDetailUrlIntents({
    eventId,
    viewerId,
    event,
    isSignInRequired,
    search,
    joinWaitlist: participation.joinWaitlist,
  })

  return (
    <>
      <Seo
        title={event?.title ?? (isNotFound ? "Akce není dostupná" : "Akce")}
        // „jen přes odkaz“, members-only or unavailable: not for search results, where the place,
        // the time and the organizer would be found by anyone (QA-A431)
        isNoIndex={isEventNoIndex(event, isPending)}
        // schema.org/Event for Google's event results, a public event only (QA-A019)
        structuredData={eventJsonLd(event)}
      />
      <AppHeader />
      <main className="flex-1">
        {membersOnlyGroupId ? (
          <div className={cn(PAGE, "gap-4")}>
            <BackLink {...EVENTS_BACK} />
            <MembersOnlyEvent
              groupId={membersOnlyGroupId}
              viewerId={viewerId}
              signInFrom={signInFrom}
              onMember={retry}
            />
          </div>
        ) : (
          <EventDetailContent
            eventId={eventId}
            data={data}
            viewerId={viewerId}
            user={session.user}
            signInFrom={signInFrom}
            participation={participation}
            search={search}
          />
        )}
      </main>
    </>
  )
}
