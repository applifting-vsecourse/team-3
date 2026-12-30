import { useQuery } from "@tanstack/react-query"

import { myEventRatingQueryOptions } from "@/features/events/api/ratingQueryOptions"
import { useEventManagement } from "@/features/events/components/management/EventManagement"
import { useEventDetail } from "@/features/events/hooks/useEventDetail"
import { isOutsideGroup } from "@/features/events/lib/outsideGroup"
import { canRateEvent, myEventStarsOf } from "@/features/events/lib/rating"
import { groupQueryOptions } from "@/features/groups/api/groupsQueryOptions"

/** Everything the detail page loads; `viewerId` undefined while the session loads. */
export function useEventDetailData(eventId: string, viewerId: string | null | undefined) {
  // live for who manages it: new requests, and the capacity when someone joins or leaves (#53);
  // the query refreshes only for them
  const detail = useEventDetail(eventId, viewerId, { isLive: true })
  const { event } = detail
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
  return {
    detail,
    management,
    organizerGroup,
    isOutsideGroup: isViewerOutsideGroup,
    myEventStars: myEventStarsOf(myRatingQuery),
  }
}
