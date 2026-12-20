import { useMutation, useQueryClient } from "@tanstack/react-query"

import { api } from "@/lib/api-client"
import { NOTIFICATIONS_ROOT } from "@/lib/query-roots"

import { eventDetailSchema } from "@/features/events/api/eventSchemas"
import { eventKeys } from "@/features/events/api/eventsQueryOptions"

/** POST /api/events/:id/cancel — the event leaves the list and the map (#52). */
export function useCancelEvent(eventId: string, viewerId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (reason: string) =>
      eventDetailSchema.parse(
        await api.post(`events/${encodeURIComponent(eventId)}/cancel`, { json: { reason } }).json(),
      ),
    onSuccess: async (event) => {
      // the management page asks for the detail every few seconds: an answer
      // still on its way may be from before the cancelling
      await queryClient.cancelQueries({ queryKey: eventKeys.detail(eventId, viewerId) })
      queryClient.setQueryData(eventKeys.detail(eventId, viewerId), event)
      void queryClient.invalidateQueries({ queryKey: eventKeys.lists() })
      // its waiting requests no longer wait on the bell (#596, review #703); the notifications
      // feature's `notificationKeys.all()`, which a feature can't import from another
      void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_ROOT })
    },
    // a refusal (already cancelled elsewhere, already started) means the
    // cached detail is out of date: refetch it, so „Zrušit akci“ goes away
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: eventKeys.detail(eventId, viewerId) })
    },
  })
}
