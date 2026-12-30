import type { QueueTarget } from "@/features/admin/api/reportQueueApi"

import { DeleteRatingDecision } from "./DeleteRatingDecision"
import { HideDecision } from "./HideDecision"
import { HideGroupDecision } from "./HideGroupDecision"

export function MainDecision({ target, viewerId }: { target: QueueTarget; viewerId: string }) {
  if (target.targetType === "event" && target.context?.kind === "event") {
    // a deactivated or cancelled event has nothing more to deactivate
    return target.context.status === "published" ? (
      <HideDecision
        eventId={target.targetId}
        viewerId={viewerId}
      />
    ) : null
  }
  if (target.targetType === "group") {
    // a group its admin or the superadmin deactivated has nothing more to deactivate
    return target.targetState === "active" ? <HideGroupDecision groupId={target.targetId} /> : null
  }
  if (
    (target.targetType === "rating" || target.targetType === "participant_rating") &&
    target.rating
  ) {
    return (
      <DeleteRatingDecision
        kind={target.targetType}
        ratingId={target.targetId}
      />
    )
  }
  return null
}
