import { personLabel } from "@/lib/person"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import {
  EventManagement,
  type EventManagementState,
} from "@/features/events/components/management/EventManagement"
import { ReportDialog } from "@/features/reports/components/ReportDialog"
import { canReportRating, type ReportViewer } from "@/features/reports/lib/canReport"

type ManagementSectionProps = {
  event: EventDetail
  viewerId: string
  /** Who may report a rating. */
  user: ReportViewer
  state: EventManagementState
  /** The offer to promote says how many are missing, so the section doesn't. */
  hasPromotionOffer: boolean
}

/** The organizer's „Správa akce“, with „Nahlásit“ from the reports feature at the ratings. */
export function ManagementSection({
  event,
  viewerId,
  user,
  state,
  hasPromotionOffer,
}: ManagementSectionProps) {
  return (
    <EventManagement
      event={event}
      viewerId={viewerId}
      state={state}
      isShareStepHidden={hasPromotionOffer}
      // #67: a participant's rating the organizer finds offensive, spam or spiteful
      renderRatingReport={(rating) =>
        canReportRating({ authorId: rating.author.id }, user) ? (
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
  )
}
