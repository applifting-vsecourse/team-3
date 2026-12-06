import { useMutation, useQueryClient } from "@tanstack/react-query"

import { api } from "@/lib/api-client"

import { notificationKeys } from "@/features/notifications/api/notificationsQueryOptions"
import type { WaitingDecision } from "@/features/notifications/api/notificationsSchemas"

export type Answer = "approve" | "reject"

/**
 * The other features' query roots (`eventKeys.all()`, `groupKeys.all()`, `friendsKeys.all()`),
 * which a feature can't import from another: a decided request changes the event's or group's
 * management and the friends' lists.
 */
const DECIDED_ELSEWHERE = { event: ["events"], group: ["groups"], friend: ["friends"] } as const

const send = (decision: WaitingDecision, answer: Answer): Promise<unknown> => {
  const target = encodeURIComponent(decision.targetId)
  const user = encodeURIComponent(decision.userId)
  switch (decision.kind) {
    case "event":
      return api.post(`events/${target}/participants/${answer}`, {
        json: { userIds: [decision.userId] },
      })
    case "group":
      return api.post(`groups/${target}/requests/${user}/${answer}`)
    case "friend":
      // „Přijmout“ is asking back, which makes friends (#307); „Zamítnout“ refuses quietly
      return answer === "approve"
        ? api.post(`friends/${user}`)
        : api.patch(`friends/${user}`, { json: { status: "rejected" } })
  }
}

/**
 * „Schválit“ / „Přijmout“ and „Zamítnout“ right in a „Čeká na tebe“ row (N13, #596, Figma C-07):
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
    onSettled: (_data, _error, { decision }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: notificationKeys.all() }),
        queryClient.invalidateQueries({ queryKey: DECIDED_ELSEWHERE[decision.kind] }),
      ]),
  })
}
