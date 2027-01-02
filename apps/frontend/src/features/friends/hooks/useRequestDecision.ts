import { useEffect, useRef, type RefObject } from "react"
import { toast } from "sonner"

import type { FriendshipState } from "@/features/friends/api/friendsSchemas"

import { useFriendshipChange } from "./useFriendMutations"

type RequestDecisionInput = {
  userId: string
  /** The person's name, for the toast. */
  name: string
  /** How the viewer stands to them now; undefined while the profile loads. */
  state: FriendshipState | null | undefined
  /** Refreshes what shows the state; the request counts as decided once it resolves. */
  onChanged: () => Promise<unknown>
  /** What stands for the friendship once the request is gone; it takes the focus over. */
  nextFocusRef: RefObject<HTMLElement | null>
}

/**
 * Accepting or refusing a request that waits for me. It lives in the page, not in the card: the
 * card leaves with the decision, and with it would go the toast and the button that had the focus.
 */
export function useRequestDecision({
  userId,
  name,
  state,
  onChanged,
  nextFocusRef,
}: RequestDecisionInput) {
  const accept = useFriendshipChange("accept", onChanged)
  const reject = useFriendshipChange("reject", onChanged)
  const isDecidedHere = useRef(false)

  useEffect(() => {
    if (!isDecidedHere.current || state === undefined || state === "incoming") return
    isDecidedHere.current = false
    // only a focus that left with the card: who has moved on meanwhile stays where they are
    if (document.activeElement === document.body) nextFocusRef.current?.focus()
  }, [state, nextFocusRef])

  const decide = (change: typeof accept, done: string) => () => {
    isDecidedHere.current = true
    change.mutate(userId, {
      onSuccess: () => toast.success(done),
      onError: (error) => toast.error(error.message),
    })
  }
  return {
    pending: accept.isPending ? ("accept" as const) : reject.isPending ? ("reject" as const) : null,
    // accept only accepts: on a stale page it never sends a new request
    accept: decide(accept, `${name} je teď mezi přáteli.`),
    reject: decide(reject, "Žádost odmítnuta."),
  }
}
