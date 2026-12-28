import { useQuery } from "@tanstack/react-query"
import { createFileRoute, useLocation } from "@tanstack/react-router"
import { toast } from "sonner"

import { AppHeader } from "@/app/AppHeader"
import { BackLink } from "@/components/BackLink/BackLink"
import { Seo } from "@/components/Seo"
import { PAGE } from "@/lib/pageLayout"
import { personLabel } from "@/lib/person"
import { cn } from "@/lib/utils"

import { useSession } from "@/features/auth/hooks/useSession"
import { redirectFrom } from "@/features/auth/lib/redirect"
import type { EventDetail } from "@/features/events/api/eventSchemas"
import { myEventRatingQueryOptions } from "@/features/events/api/ratingQueryOptions"
import {
  EventCancelSection,
  EventEditButton,
} from "@/features/events/components/detail/EventActions"
import { EventDetailView } from "@/features/events/components/detail/EventDetailView"
import { EventMessages } from "@/features/events/components/detail/EventMessages"
import { ParticipationAction } from "@/features/events/components/detail/ParticipationAction"
import { SimilarEvents } from "@/features/events/components/detail/SimilarEvents"
import {
  EventManagement,
  OrganizerAction,
  useEventManagement,
} from "@/features/events/components/management/EventManagement"
import { SendEventMessageButton } from "@/features/events/components/management/SendEventMessageButton"
import { useCancelEvent } from "@/features/events/hooks/useCancelEvent"
import { useEventDetail } from "@/features/events/hooks/useEventDetail"
import { useRefreshExpiredSession } from "@/features/events/hooks/useRefreshExpiredSession"
import { announceSaved, useSaveEvent } from "@/features/events/hooks/useSaveEvent"
import { EVENTS_BACK } from "@/features/events/lib/eventDetailNav"
import { canWriteToParticipants, messageRecipientCount } from "@/features/events/lib/eventMessages"
import { eventStructuredData, structuredDataJson } from "@/features/events/lib/eventStructuredData"
import { isEventNoIndex, isEventOver } from "@/features/events/lib/formatEvent"
import { isOutsideGroup } from "@/features/events/lib/outsideGroup"
import { canRateEvent, myEventStarsOf } from "@/features/events/lib/rating"
import { canSaveEvent } from "@/features/events/lib/savedEvents"
import { groupQueryOptions } from "@/features/groups/api/groupsQueryOptions"
import { GroupOrganizer } from "@/features/groups/components/profile/GroupOrganizer"
import {
  MembersOnlyEvent,
  MembersOnlyJoin,
} from "@/features/groups/components/profile/MembersOnlyEvent"
import { eventDetailSearchSchema } from "@/features/premium/lib/premiumSearch"
import { ReportDialog } from "@/features/reports/components/ReportDialog"
import { canReportEvent, canReportRating } from "@/features/reports/lib/canReport"

import { EventDetailDialogs } from "./-akce-detail/EventDetailDialogs"
import { EventModeration } from "./-akce-detail/EventModeration"
import { useDetailUrlIntents } from "./-akce-detail/useDetailUrlIntents"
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
  // live for who manages it: new requests, and the capacity when someone joins or leaves (#53);
  // the query refreshes only for them
  const { event, isPending, isNotFound, isSignInRequired, membersOnlyGroupId, error, retry } =
    useEventDetail(eventId, viewerId, { isLive: true })
  // the organizer's „Správa akce“ is part of the detail (#557, PO 29. 11.)
  const management = useEventManagement(eventId, event, viewerId)
  // a group's event shows the group's card and admins (A-05g); the group page is public
  const groupId = event?.group?.id
  const { data: organizerGroup } = useQuery({
    ...groupQueryOptions(groupId ?? "", viewerId),
    enabled: groupId !== undefined,
  })
  // the superadmin outside the group of a members-only event (#308): the way
  // into the group instead of „Přijdu“, which the API refuses (review #380)
  const isViewerOutsideGroup =
    event !== undefined && isOutsideGroup(event, viewerId, organizerGroup?.viewerMembership)
  // the stars already given, so the detail doesn't ask to rate a rated event again (#528);
  // the rating page's own query, which saving a rating fills in
  const myRatingQuery = useQuery({
    ...myEventRatingQueryOptions(eventId, viewerId ?? ""),
    enabled: event !== undefined && canRateEvent(event, viewerId ?? null, new Date()),
  })
  const location = useLocation()
  const participation = useParticipationCallbacks(eventId, session.user?.id ?? "")
  const signInFrom = redirectFrom(location)
  const cancelEvent = useCancelEvent(eventId, session.user?.id ?? "")
  // „Uložit akci“ (PO-07, #546): a bookmark for later, no place
  const saveEvent = useSaveEvent(eventId, session.user?.id ?? "")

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
          <EventDetailView
            event={event}
            organizerGroup={organizerGroup ? <GroupOrganizer group={organizerGroup} /> : undefined}
            viewerId={viewerId}
            save={
              event &&
              canSaveEvent(event, {
                isSignedIn: Boolean(session.user),
                isOutsideGroup: isViewerOutsideGroup,
              })
                ? {
                    isSaved: event.saved,
                    isPending: saveEvent.isPending,
                    onSavedChange: (shouldSave) =>
                      saveEvent.mutate(shouldSave, {
                        onSuccess: (updated) => announceSaved(updated.saved),
                        // the API's 409 says why, in Czech (e.g. „Zrušenou akci uložit nejde.“)
                        onError: (saveError) => toast.error(saveError.message),
                      }),
                  }
                : undefined
            }
            messages={
              // the organizer's messages go to whoever got the names of who is coming;
              // the API decides both (#174, #176)
              // a deactivated event has none to read: its messages are 404, also to the superadmin (#308)
              event?.participants && viewerId && event.status !== "hidden" ? (
                <EventMessages
                  eventId={eventId}
                  viewerId={viewerId}
                  isOrganizer={event.organizer.id === viewerId}
                  canWrite={
                    canWriteToParticipants(event, viewerId) && !isEventOver(event, new Date())
                  }
                  // PO 26. 11.: writing from the detail too; not twice when writing is already
                  // the organizer's next step in the action (#557)
                  writeAction={
                    canWriteToParticipants(event, viewerId) &&
                    !isEventOver(event, new Date()) &&
                    management.step?.action !== "write" ? (
                      <SendEventMessageButton
                        eventId={eventId}
                        viewerId={viewerId}
                        recipientCount={messageRecipientCount(
                          event.participants,
                          event.organizer.id,
                        )}
                      />
                    ) : undefined
                  }
                />
              ) : null
            }
            report={
              // PO-17 (#542): not for the organizer nor who manages it, nor a visitor
              event && canReportEvent(event, session.user) ? (
                <ReportDialog
                  targetType="event"
                  targetId={event.id}
                  label="Nahlásit akci"
                />
              ) : null
            }
            similar={
              // #351: alternatives, also under a cancelled event; a deactivated one has none.
              // Not before the session is known: the answer depends on the viewer.
              event && event.status !== "hidden" && viewerId !== undefined ? (
                <SimilarEvents
                  event={event}
                  viewerId={viewerId}
                />
              ) : undefined
            }
            management={
              event && viewerId && management.isManaging ? (
                <EventManagement
                  event={event}
                  viewerId={viewerId}
                  state={management}
                  // #67: a participant's rating the organizer finds offensive, spam or spiteful
                  renderRatingReport={(rating) =>
                    canReportRating({ authorId: rating.author.id }, session.user) ? (
                      <ReportDialog
                        targetType="rating"
                        targetId={rating.id}
                        label="Nahlásit"
                        title="Nahlásit hodnocení"
                        triggerName={`Nahlásit hodnocení od ${personLabel(rating.author)}`}
                        quote={rating.comment}
                        stars={{
                          stars: rating.eventStars,
                          organizerStars: rating.organizerStars,
                        }}
                        className="-ml-2"
                      />
                    ) : null
                  }
                />
              ) : undefined
            }
            isShareInAction={management.step?.action === "share"}
            isLoading={isPending}
            isNotFound={isNotFound}
            error={error}
            onRetry={retry}
            participation={
              event ? (
                <ParticipationAction
                  // its „Máš místo“ is this event's moment of joining: another event's detail
                  // starts fresh, not with the place just taken elsewhere (review #423)
                  key={event.id}
                  event={event}
                  viewer={session.user ? { id: session.user.id } : null}
                  signInFrom={signInFrom}
                  isPending={participation.isPending}
                  organizerAction={
                    // undefined without a next step: „Přijdu“ is then the action itself
                    viewerId && management.step ? (
                      <OrganizerAction
                        event={event}
                        viewerId={viewerId}
                        state={management}
                      />
                    ) : undefined
                  }
                  myEventStars={myEventStarsOf(myRatingQuery)}
                  outsideGroup={
                    isViewerOutsideGroup ? (
                      organizerGroup ? (
                        <MembersOnlyJoin
                          group={organizerGroup}
                          viewerId={viewerId}
                          signInFrom={signInFrom}
                        />
                      ) : null
                    ) : undefined
                  }
                  onJoin={participation.onJoin}
                  waitlist={participation.waitlist}
                  onLeave={() => participation.onLeave(event)}
                />
              ) : null
            }
            editAction={event ? <EventEditButton event={event} /> : null}
            cancelSection={
              event ? (
                <EventCancelSection
                  event={event}
                  isCancelling={cancelEvent.isPending}
                  onCancel={(reason) =>
                    cancelEvent.mutateAsync(reason).then(
                      () => toast.success("Akce je zrušená."),
                      (cancelError: Error) => {
                        toast.error(cancelError.message)
                        throw cancelError
                      },
                    )
                  }
                />
              ) : null
            }
            organizerActions={
              event ? (
                <>
                  <EventModeration
                    event={event}
                    viewerId={session.user?.id ?? ""}
                  />
                  <EventDetailDialogs
                    event={event}
                    viewerId={viewerId}
                    search={search}
                  />
                </>
              ) : null
            }
          />
        )}
      </main>
    </>
  )
}
