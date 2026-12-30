import { EventEditButton } from "@/features/events/components/detail/EventActions"
import { EventDetailView } from "@/features/events/components/detail/EventDetailView"
import { SimilarEvents } from "@/features/events/components/detail/SimilarEvents"
import { GroupOrganizer } from "@/features/groups/components/profile/GroupOrganizer"
import type { EventDetailSearch } from "@/features/premium/lib/premiumSearch"
import { isPromotionOffered } from "@/features/premium/lib/promotionOffer"
import type { ReportViewer } from "@/features/reports/lib/canReport"

import { CancelSection } from "./CancelSection"
import { EventReport } from "./EventReport"
import { EventVisibility } from "./EventVisibility"
import { ManagementSection } from "./ManagementSection"
import { MessagesSection } from "./MessagesSection"
import { OrganizerActions } from "./OrganizerActions"
import { ParticipationSection } from "./ParticipationSection"
import type { useEventDetailData } from "./useEventDetailData"
import type { useParticipationCallbacks } from "./useParticipationCallbacks"
import { useSaveToggle } from "./useSaveToggle"

type EventDetailContentProps = {
  eventId: string
  data: ReturnType<typeof useEventDetailData>
  viewerId: string | null | undefined
  user: ReportViewer
  signInFrom: string
  participation: ReturnType<typeof useParticipationCallbacks>
  search: EventDetailSearch
}

/** Which parts of the detail this viewer gets; the parts of other features are put in here. */
export function EventDetailContent({
  eventId,
  data,
  viewerId,
  user,
  signInFrom,
  participation,
  search,
}: EventDetailContentProps) {
  const { detail, management, organizerGroup, isOutsideGroup, myEventStars } = data
  const { event, isPending, isNotFound, error, retry } = detail
  const save = useSaveToggle(eventId, event, {
    viewerId: user?.id ?? null,
    isOutsideGroup,
  })
  const hasPromotionOffer = event !== undefined && isPromotionOffered(event, viewerId)
  const visibility = event ? (
    <EventVisibility
      event={event}
      viewerId={viewerId}
      search={search}
    />
  ) : null
  return (
    <EventDetailView
      event={event}
      organizerGroup={organizerGroup ? <GroupOrganizer group={organizerGroup} /> : undefined}
      viewerId={viewerId}
      save={save}
      messages={
        // the organizer's messages go to whoever got the names of who is coming;
        // the API decides both (#174, #176)
        // a deactivated event has none to read: its messages are 404, also to the superadmin (#308)
        event?.participants && viewerId && event.status !== "hidden" ? (
          <MessagesSection
            event={event}
            participants={event.participants}
            viewerId={viewerId}
            isWritingNextStep={management.step?.action === "write"}
          />
        ) : null
      }
      report={
        event ? (
          <EventReport
            event={event}
            user={user}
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
          <ManagementSection
            event={event}
            viewerId={viewerId}
            user={user}
            state={management}
            hasPromotionOffer={hasPromotionOffer}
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
          <ParticipationSection
            event={event}
            viewerId={viewerId}
            signInFrom={signInFrom}
            participation={participation}
            management={management}
            myEventStars={myEventStars}
            isOutsideGroup={isOutsideGroup}
            hasPromotionOffer={hasPromotionOffer}
            group={organizerGroup}
          />
        ) : null
      }
      editAction={
        event ? (
          <EventEditButton
            event={event}
            isQuiet={hasPromotionOffer}
          />
        ) : null
      }
      promotionOffer={hasPromotionOffer ? visibility : null}
      cancelSection={
        event ? (
          <CancelSection
            event={event}
            viewerId={user?.id ?? ""}
          />
        ) : null
      }
      organizerActions={
        event ? (
          <OrganizerActions
            event={event}
            viewerId={viewerId}
            search={search}
            visibility={hasPromotionOffer ? null : visibility}
          />
        ) : null
      }
    />
  )
}
