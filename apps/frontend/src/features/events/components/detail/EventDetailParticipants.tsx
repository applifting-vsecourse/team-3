import { wasHeld } from "@/lib/occupancy"

import type { EventDetail } from "@/features/events/api/eventSchemas"

import { EventParticipants } from "./EventParticipants"

type EventDetailParticipantsProps = {
  event: EventDetail
  viewerId?: string | null
  isOver: boolean
}

/** „Kdo jde“ of this event: what a cancelled one, or one that is over, says about its people. */
export function EventDetailParticipants({ event, viewerId, isOver }: EventDetailParticipantsProps) {
  const isCancelled = event.status === "cancelled"
  return (
    <EventParticipants
      approvedCount={event.approvedCount}
      offAppCount={event.offAppCount}
      maxParticipants={event.maxParticipants}
      participants={event.participants}
      isWaitingForApproval={event.myParticipation === "pending"}
      viewerId={viewerId}
      isClosed={isCancelled || isOver}
      isFull={event.isFull}
      // a cancelled event never took place: no „Kdo byl“, it keeps who had signed up
      isOver={isOver && !isCancelled}
      // nor one over below its minimum, „Nekonalo se“ (QA-A036)
      isNotHeld={isOver && !isCancelled && !wasHeld(event)}
    />
  )
}
