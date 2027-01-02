import type { ComponentProps } from "react"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import { ParticipationAction } from "@/features/events/components/detail/participation/ParticipationAction"
import {
  OrganizerAction,
  type EventManagementState,
} from "@/features/events/components/management/EventManagement"
import { MembersOnlyJoin } from "@/features/groups/components/profile/MembersOnlyEvent"

import type { useParticipationCallbacks } from "./useParticipationCallbacks"

type ParticipationSectionProps = {
  event: EventDetail
  /** null for a visitor, undefined while the session loads. */
  viewerId: string | null | undefined
  signInFrom: string
  participation: ReturnType<typeof useParticipationCallbacks>
  management: EventManagementState
  myEventStars: ComponentProps<typeof ParticipationAction>["myEventStars"]
  isOutsideGroup: boolean
  /** „Promovat akci“ is the prominent button then, the organizer's next step beside it isn't. */
  hasPromotionOffer: boolean
  /** The event's group, once it loads. */
  group: ComponentProps<typeof MembersOnlyJoin>["group"] | undefined
}

/** The detail's one action: „Přijdu“, the organizer's next step or the way into the group. */
export function ParticipationSection({
  event,
  viewerId,
  signInFrom,
  participation,
  management,
  myEventStars,
  isOutsideGroup,
  hasPromotionOffer,
  group,
}: ParticipationSectionProps) {
  return (
    <ParticipationAction
      // its „Máš místo“ is this event's moment of joining: another event's detail
      // starts fresh, not with the place just taken elsewhere (review #423)
      key={event.id}
      event={event}
      viewer={viewerId ? { id: viewerId } : null}
      signInFrom={signInFrom}
      isPending={participation.isPending}
      organizerAction={
        // undefined without a next step: „Přijdu“ is then the action itself
        viewerId && management.step ? (
          <OrganizerAction
            event={event}
            viewerId={viewerId}
            state={management}
            isQuiet={hasPromotionOffer}
          />
        ) : undefined
      }
      myEventStars={myEventStars}
      outsideGroup={
        isOutsideGroup ? (
          group ? (
            <MembersOnlyJoin
              group={group}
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
  )
}
