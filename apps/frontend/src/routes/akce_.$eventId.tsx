import { useEffect, useRef } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute, useLocation, useNavigate } from "@tanstack/react-router"
import { toast } from "sonner"

import { AppHeader } from "@/app/AppHeader"
import { ROUTES } from "@/app/routes"
import { BackLink } from "@/components/BackLink/BackLink"
import { Seo } from "@/components/Seo"
import { isPremiumEnabled } from "@/config/env"
import { PAGE } from "@/lib/pageLayout"
import { personLabel } from "@/lib/person"
import { cn } from "@/lib/utils"

import { adminKeys } from "@/features/admin/api/adminApi"
import { useSession } from "@/features/auth/hooks/useSession"
import { redirectFrom } from "@/features/auth/lib/redirect"
import type { EventDetail } from "@/features/events/api/eventSchemas"
import { eventKeys } from "@/features/events/api/eventsQueryOptions"
import { homeKeys } from "@/features/events/api/homeQueryOptions"
import { myEventRatingQueryOptions } from "@/features/events/api/ratingQueryOptions"
import {
  EventActions,
  EventCancelSection,
  EventEditButton,
} from "@/features/events/components/detail/EventActions"
import { EventDetailView, EVENTS_BACK } from "@/features/events/components/detail/EventDetailView"
import { EventMessages } from "@/features/events/components/detail/EventMessages"
import { ParticipationAction } from "@/features/events/components/detail/ParticipationAction"
import { ShareEventButton } from "@/features/events/components/detail/ShareEventButton"
import { SimilarEvents } from "@/features/events/components/detail/SimilarEvents"
import {
  EventManagement,
  OrganizerAction,
  useEventManagement,
} from "@/features/events/components/management/EventManagement"
import { SendEventMessageButton } from "@/features/events/components/management/SendEventMessageButton"
import { useCancelEvent } from "@/features/events/hooks/useCancelEvent"
import { useEventDetail } from "@/features/events/hooks/useEventDetail"
import { useHideEvent, useUnhideEvent } from "@/features/events/hooks/useModerateEvent"
import {
  useJoinEvent,
  useJoinWaitlist,
  useLeaveEvent,
  useLeaveWaitlist,
} from "@/features/events/hooks/useParticipation"
import { useRefreshExpiredSession } from "@/features/events/hooks/useRefreshExpiredSession"
import { announceSaved, useSaveEvent } from "@/features/events/hooks/useSaveEvent"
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
import { EventTopping } from "@/features/premium/components/EventTopping"
import { PublishedDialog } from "@/features/premium/components/PublishedDialog"
import {
  dialogSearchOnOpen,
  dialogTabOf,
  eventDetailSearchSchema,
  toppingSignInFrom,
  type EventDetailSearch,
} from "@/features/premium/lib/premiumSearch"
import { ReportDialog } from "@/features/reports/components/ReportDialog"
import { canReportEvent, canReportRating } from "@/features/reports/lib/canReport"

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
  const join = useJoinEvent(eventId, session.user?.id ?? "")
  const leave = useLeaveEvent(eventId, session.user?.id ?? "")
  // PO-08 (#547): waiting for a place on a full event
  const joinWaitlist = useJoinWaitlist(eventId, session.user?.id ?? "")
  const leaveWaitlist = useLeaveWaitlist(eventId, session.user?.id ?? "")
  const signInFrom = redirectFrom(location)
  const cancelEvent = useCancelEvent(eventId, session.user?.id ?? "")
  // the superadmin's interventions (#308)
  const hideEvent = useHideEvent(eventId, session.user?.id ?? "")
  const unhideEvent = useUnhideEvent(eventId, session.user?.id ?? "")
  // „Uložit akci“ (PO-07, #546): a bookmark for later, no place
  const saveEvent = useSaveEvent(eventId, session.user?.id ?? "")

  useRefreshExpiredSession(viewerId, event)

  // A members-only event: a visitor signs in and comes back to it (B-026).
  // Once, from an effect, and back to the event's own path: while the login
  // loads this page is still mounted with the login's location, so a `from`
  // taken from the location (or a <Navigate> rendered on every pass) kept
  // sending the visitor to a login of the login.
  const navigate = useNavigate()
  const { topovat, propagovat, cekat, zverejneno } = Route.useSearch()
  const queryClient = useQueryClient()
  // a deactivation here changes Správa (#353): its lists, the panel and the header's count
  const refreshAdmin = () => void queryClient.invalidateQueries({ queryKey: adminKeys.all() })
  // The organizer's e-mail opens the dialog (?topovat=1, #69; ?propagovat=1, #104): a visitor
  // signs in first and comes back to it (review #567).
  const toppingFrom = toppingSignInFrom({
    eventId,
    topovat,
    propagovat,
    viewerId,
    isEnabled: isPremiumEnabled,
  })
  const signInTo = toppingFrom ?? (isSignInRequired ? `/akce/${encodeURIComponent(eventId)}` : null)
  useEffect(() => {
    if (signInTo) {
      void navigate({
        to: ROUTES.login,
        search: { from: signInTo },
        replace: true,
      })
    }
  }, [signInTo, navigate])

  // QA-A008: signed in from „Čekat na místo“ of a full event: on the waitlist once, then the
  // address forgets it; a place freed meanwhile leaves „Přijdu“ to them instead
  const hasWaitIntentRun = useRef(false)
  useEffect(() => {
    if (cekat !== 1 || !viewerId || !event || hasWaitIntentRun.current) return
    hasWaitIntentRun.current = true
    void navigate({
      to: ".",
      search: (prev: EventDetailSearch) => ({ ...prev, cekat: undefined }),
      replace: true,
    })
    if (event.isFull && !event.isOnWaitlist && event.myParticipation === null) {
      joinWaitlist.mutateAsync().then(
        () => toast.success("Čekáš na místo. Až se uvolní, dáme ti vědět."),
        (waitError: Error) => toast.error(waitError.message),
      )
    }
  }, [cekat, viewerId, event, navigate, joinWaitlist])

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
                  isPending={join.isPending || leave.isPending}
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
                  onJoin={(message) =>
                    join.mutateAsync(message).then(
                      (updated) => {
                        toast.success(
                          updated.myParticipation === "pending"
                            ? "Žádost je odeslaná."
                            : "Máš na akci místo.",
                        )
                        return updated
                      },
                      // the API's 409 says why, in Czech (e.g. „Akce je plná.“)
                      (joinError: Error) => {
                        toast.error(joinError.message)
                        throw joinError
                      },
                    )
                  }
                  waitlist={{
                    isPending: joinWaitlist.isPending || leaveWaitlist.isPending,
                    onJoin: () =>
                      joinWaitlist.mutateAsync().then(
                        () => toast.success("Čekáš na místo. Až se uvolní, dáme ti vědět."),
                        // the API's 409 says why, e.g. „Na akci je volné místo, přihlas se rovnou.“
                        (waitError: Error) => {
                          toast.error(waitError.message)
                          throw waitError
                        },
                      ),
                    onLeave: () =>
                      leaveWaitlist.mutateAsync().then(
                        () => toast.success("Na místo už nečekáš."),
                        (leaveWaitError: Error) => {
                          toast.error(leaveWaitError.message)
                          throw leaveWaitError
                        },
                      ),
                  }}
                  onLeave={() => {
                    // a withdrawn request never had a place to give up
                    const isWithdrawingRequest = event.myParticipation === "pending"
                    return leave.mutateAsync().then(
                      () =>
                        toast.success(
                          isWithdrawingRequest ? "Žádost je stažená." : "Na akci už nejdeš.",
                        ),
                      (leaveError: Error) => {
                        toast.error(leaveError.message)
                        throw leaveError
                      },
                    )
                  }}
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
                  <EventActions
                    event={event}
                    isModerating={hideEvent.isPending || unhideEvent.isPending}
                    onHide={(reason) =>
                      hideEvent
                        .mutateAsync(reason)
                        .then(
                          () => toast.success("Akce je deaktivovaná."),
                          (hideError: Error) => {
                            toast.error(hideError.message)
                            throw hideError
                          },
                        )
                        // Správa's lists and the header's count know it too (#353)
                        .finally(refreshAdmin)
                    }
                    onUnhide={() =>
                      unhideEvent.mutate(undefined, {
                        onSuccess: () => toast.success("Akce je zase zveřejněná."),
                        onError: (unhideError) => toast.error(unhideError.message),
                        onSettled: refreshAdmin,
                      })
                    }
                  />
                  {/* N26: just published — „Akce je venku“, share it or top it */}
                  <PublishedDialog
                    viewerId={event.organizer.id}
                    isOpen={zverejneno === 1 && viewerId === event.organizer.id}
                    onClose={() =>
                      void navigate({
                        to: ".",
                        search: (prev) => ({ ...prev, zverejneno: undefined }),
                        replace: true,
                      })
                    }
                    share={
                      <ShareEventButton
                        event={event}
                        label="Sdílet odkaz"
                        variant="default"
                        className="h-11"
                      />
                    }
                    onTop={
                      // the rules of EventTopping: the paid plan on, the organizer, a public
                      // published event still ahead
                      isPremiumEnabled &&
                      event.status === "published" &&
                      event.visibility === "public" &&
                      event.startsAt > new Date()
                        ? () =>
                            void navigate({
                              to: ".",
                              search: (prev) => ({ ...prev, zverejneno: undefined, topovat: 1 }),
                              replace: true,
                            })
                        : undefined
                    }
                  />
                  <EventTopping
                    event={event}
                    viewerId={viewerId}
                    isOpen={topovat === 1 || propagovat === 1}
                    // a link or the payment names its tab (#104, review #579)
                    initialTab={dialogTabOf({ topovat, propagovat })}
                    // on top of the lists and the landing page now, and the detail's own flag
                    onTopped={() => {
                      void queryClient.invalidateQueries({
                        queryKey: [...eventKeys.details(), eventId],
                      })
                      void queryClient.invalidateQueries({ queryKey: eventKeys.lists() })
                      // named on its own, so the landing page stays fresh even if its key moves
                      void queryClient.invalidateQueries({ queryKey: homeKeys.all() })
                    }}
                    // the dialog's state lives in the URL: the e-mail and the payment open it
                    onOpenChange={(isOpen) =>
                      void navigate({
                        to: ".",
                        search: isOpen
                          ? dialogSearchOnOpen(event.missingToMin ?? 0)
                          : { topovat: undefined, propagovat: undefined },
                        replace: true,
                      })
                    }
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
