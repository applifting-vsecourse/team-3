import { toast } from "sonner"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import { EventCancelSection } from "@/features/events/components/detail/EventActions"
import { useCancelEvent } from "@/features/events/hooks/useCancelEvent"

type CancelSectionProps = { event: EventDetail; viewerId: string }

/** „Zrušit akci“: a refusal is a toast and the dialog stays open to try again. */
export function CancelSection({ event, viewerId }: CancelSectionProps) {
  const cancelEvent = useCancelEvent(event.id, viewerId)
  return (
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
  )
}
