import type { EventDetail } from "@/features/events/api/eventSchemas"
import { EventMessages } from "@/features/events/components/detail/EventMessages"
import { SendEventMessageButton } from "@/features/events/components/management/SendEventMessageButton"
import { canWriteToParticipants, messageRecipientCount } from "@/features/events/lib/eventMessages"
import { isEventOver } from "@/features/events/lib/formatEvent"

type MessagesSectionProps = {
  event: EventDetail
  /** Only who got the names of who is coming sees the messages. */
  participants: NonNullable<EventDetail["participants"]>
  viewerId: string
  /** Writing is already the organizer's next step in the action. */
  isWritingNextStep: boolean
}

/** „Zprávy od organizátora“, with „Napsat účastníkům“ for who may write. */
export function MessagesSection({
  event,
  participants,
  viewerId,
  isWritingNextStep,
}: MessagesSectionProps) {
  const canWrite = canWriteToParticipants(event, viewerId) && !isEventOver(event, new Date())
  return (
    <EventMessages
      eventId={event.id}
      viewerId={viewerId}
      isOrganizer={event.organizer.id === viewerId}
      canWrite={canWrite}
      // PO 26. 11.: writing from the detail too; not twice when writing is already
      // the organizer's next step in the action (#557)
      writeAction={
        canWrite && !isWritingNextStep ? (
          <SendEventMessageButton
            eventId={event.id}
            viewerId={viewerId}
            recipientCount={messageRecipientCount(participants, event.organizer.id)}
          />
        ) : undefined
      }
    />
  )
}
