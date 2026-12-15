import { useMutation, useQueryClient } from "@tanstack/react-query"

import { api } from "@/lib/api-client"
import { NOTIFICATIONS_ROOT } from "@/lib/query-roots"

import { eventParticipantsSchema } from "@/features/events/api/eventSchemas"
import { eventKeys } from "@/features/events/api/eventsQueryOptions"

export type RequestDecision =
  | { userId: string; decision: "approve" | "reject" }
  /** Several approved at once (#60): all of them or none. */
  | { userIds: string[]; decision: "approve" }

/**
 * POST /api/events/:id/participants/approve | reject (#53), one request or the
 * selected ones (#60). The answer replaces the management lists; the detail and the list
 * refetch, as an approval takes a place.
 */
export function useDecideRequest(eventId: string, viewerId: string) {
  return useManagementMutation(eventId, viewerId, (request: RequestDecision) => ({
    path: `participants/${request.decision}`,
    json: { userIds: "userIds" in request ? request.userIds : [request.userId] },
  }))
}

/** POST /api/events/:id/participants/:userId/remove (#60). */
export function useRemoveParticipant(eventId: string, viewerId: string) {
  return useManagementMutation(eventId, viewerId, (userId: string) => ({
    path: `participants/${encodeURIComponent(userId)}/remove`,
  }))
}

/** A change of who is in: the answer is the management lists as they are now. */
function useManagementMutation<TVariables>(
  eventId: string,
  viewerId: string,
  toRequest: (variables: TVariables) => { path: string; json?: unknown },
) {
  const queryClient = useQueryClient()
  // The mutation stays pending until the detail is back: it says whether the
  // event is full, and until then „Schválit“ would stay clickable after the
  // last place went. The lists (Moje akce, /akce) needn't hold the buttons.
  const refreshEvent = () => {
    void queryClient.invalidateQueries({ queryKey: eventKeys.lists() })
    // a decided request no longer waits on the bell (#596); the notifications feature's
    // `notificationKeys.all()`, which a feature can't import from another
    void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_ROOT })
    return queryClient.invalidateQueries({ queryKey: eventKeys.detail(eventId, viewerId) })
  }
  return useMutation({
    mutationFn: async (variables: TVariables) => {
      const { path, json } = toRequest(variables)
      const url = `events/${encodeURIComponent(eventId)}/${path}`
      return eventParticipantsSchema.parse(await api.post(url, json ? { json } : {}).json())
    },
    onSuccess: async (lists) => {
      // the page asks for the lists every few seconds: an answer still on its
      // way may be from before the decision and mustn't replace this one
      await queryClient.cancelQueries({ queryKey: eventKeys.participants(eventId, viewerId) })
      queryClient.setQueryData(eventKeys.participants(eventId, viewerId), lists)
      await refreshEvent()
    },
    // a refusal (full meanwhile, withdrawn, decided in another tab) means the
    // lists on screen are out of date: refetch them
    onError: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: eventKeys.participants(eventId, viewerId) }),
        refreshEvent(),
      ])
    },
  })
}
