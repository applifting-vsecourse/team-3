import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { adminKeys } from "@/features/admin/api/adminApi"
import type { EventDetail } from "@/features/events/api/eventSchemas"
import { EventActions } from "@/features/events/components/detail/EventActions"
import { useHideEvent, useUnhideEvent } from "@/features/events/hooks/useModerateEvent"

type EventModerationProps = {
  event: EventDetail
  viewerId: string
}

/** The superadmin's interventions on the detail: deactivate the event, or publish it again. */
export function EventModeration({ event, viewerId }: EventModerationProps) {
  const queryClient = useQueryClient()
  const hideEvent = useHideEvent(event.id, viewerId)
  const unhideEvent = useUnhideEvent(event.id, viewerId)
  // a deactivation here changes Správa: its lists, the panel and the header's count
  const refreshAdmin = () => void queryClient.invalidateQueries({ queryKey: adminKeys.all() })

  return (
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
          .finally(refreshAdmin)
      }
      // a promise, not callbacks of `mutate`: those are dropped when this unmounts meanwhile (the
      // phone's and the desktop's detail are two trees, turning a tablet swaps them)
      onUnhide={() =>
        void unhideEvent
          .mutateAsync()
          .then(
            () => toast.success("Akce je zase zveřejněná."),
            (unhideError: Error) => toast.error(unhideError.message),
          )
          .finally(refreshAdmin)
      }
    />
  )
}
