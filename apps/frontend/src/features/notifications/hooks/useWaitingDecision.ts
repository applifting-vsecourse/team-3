import { useMutation, useQueryClient } from "@tanstack/react-query"

import { api } from "@/lib/api-client"
import { EVENTS_ROOT, GROUPS_ROOT } from "@/lib/query-roots"

import { notificationKeys } from "@/features/notifications/api/notificationsQueryOptions"
import type { WaitingDecision } from "@/features/notifications/api/notificationsSchemas"

export type Answer = "approve" | "reject"

/**
 * A decided request changes the event's or group's management, the friends' lists and the
 * person's profile. The friends' and the public profile's roots are written out: a feature can't
 * import them from another, and only the events' and groups' roots are shared in lib/.
 */
const DECIDED_ELSEWHERE = {
  event: [EVENTS_ROOT],
  group: [GROUPS_ROOT],
  friend: [["friends"], ["public-users"]],
} as const

/**
 * Sends the answer. „Přijmout“ only accepts (QA-A108, as in Parťáci): a request the other
 * withdrew meanwhile is 409 with the API's words, never a new request nobody meant (review #705),
 * and the row is asked again either way.
 */
const send = async (decision: WaitingDecision, answer: Answer): Promise<void> => {
  const target = encodeURIComponent(decision.targetId)
  const user = encodeURIComponent(decision.person.id)
  switch (decision.kind) {
    case "event":
      await api.post(`events/${target}/participants/${answer}`, {
        json: { userIds: [decision.person.id] },
      })
      return
    case "group":
      await api.post(`groups/${target}/requests/${user}/${answer}`)
      return
    case "friend":
      if (answer === "reject") {
        await api.patch(`friends/${user}`, { json: { status: "rejected" } })
        return
      }
      await api.post(`friends/${user}`, { searchParams: { intent: "accept" } })
  }
}

/**
 * „Schválit“ / „Přijmout“ and „Zamítnout“ / „Odmítnout“ right in a „Čeká na tebe“ row (N13, #596, Figma C-07):
 * the same requests as on the event's or group's management and in Parťáci. The upozornění is
 * then read; the row leaves „Čeká na tebe“ and the bell's number goes down. Also after a refusal
 * (decided meanwhile elsewhere) everything is asked again, so the row shows what is true now.
 */
export function useWaitingDecision() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      id,
      decision,
      answer,
    }: {
      id: string
      decision: WaitingDecision
      answer: Answer
    }) => {
      await send(decision, answer)
      // decided: nothing left to read in it; a failure here only leaves the dot on
      await api.post(`notifications/${encodeURIComponent(id)}/read`).catch(() => undefined)
    },
    onSettled: (...[, , { decision }]) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: notificationKeys.all() }),
        ...DECIDED_ELSEWHERE[decision.kind].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ]),
  })
}
