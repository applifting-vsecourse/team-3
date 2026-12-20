import { useMutation, useQueryClient } from "@tanstack/react-query"

import { api } from "@/lib/api-client"
import { NOTIFICATIONS_ROOT } from "@/lib/query-roots"

import { friendsKeys } from "@/features/friends/api/friendsQueryOptions"
import { friendshipChangeSchema, type FriendshipState } from "@/features/friends/api/friendsSchemas"

/**
 * The notifications feature's `notificationKeys.all()` (a feature can't import from another): an
 * accepted or refused request no longer waits on the bell (#596).
 */

const friendPath = (userId: string) => `friends/${encodeURIComponent(userId)}`

/**
 * What the button means (QA-A108, QA-A109): „Přijmout“ only accepts and „Zrušit žádost“ only
 * cancels, so a stale page can't send a request nobody meant or end a friendship without
 * „Odebrat z přátel?“ — the API answers 409 instead and the lists refresh.
 */
type Change = "request" | "accept" | "reject" | "cancel" | "unfriend"

const send = async (change: Change, userId: string): Promise<FriendshipState> => {
  const response =
    change === "request"
      ? api.post(friendPath(userId))
      : change === "accept"
        ? api.post(friendPath(userId), { searchParams: { intent: "accept" } })
        : change === "reject"
          ? api.patch(friendPath(userId), { json: { status: "rejected" } })
          : api.delete(friendPath(userId), { searchParams: { intent: change } })
  return friendshipChangeSchema.parse(await response.json()).state
}

/**
 * The friendship changes (#307), each answering how the viewer stands to the other afterwards:
 * „Přidat do přátel“ (a request, or accepting theirs), „Odmítnout“ (quietly), „Zrušit žádost“
 * or „Odebrat z přátel“. The lists refresh either way — also after a refusal, when another tab
 * changed things. `onSettled` lets the route refresh what another feature shows (the public
 * profile's button and Kam jde): a feature doesn't reach into another one.
 */
export function useFriendshipChange(change: Change, onSettled?: () => Promise<unknown>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (userId: string) => send(change, userId),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: friendsKeys.all() }),
        queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_ROOT }),
        onSettled?.(),
      ]),
  })
}
