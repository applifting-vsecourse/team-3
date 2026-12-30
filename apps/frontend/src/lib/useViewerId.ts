import { useSyncExternalStore } from "react"
import { useQueryClient } from "@tanstack/react-query"

import { authKeys } from "@/lib/auth-keys"
import { viewerIdOf } from "@/lib/viewerChange"

/**
 * The signed-in user's id from the session the app has already loaded, null for a visitor: for a
 * feature that may not import auth (the cards' bookmark, #80). It reads the cache and listens to
 * it, without a query observer of its own: an observer would put its options on the shared
 * session query, and with no way to fetch it a later invalidation (sign-in, sign-out, a 401)
 * would fail instead of fetching the session again (review #710).
 */
export function useViewerId(): string | null {
  const queryClient = useQueryClient()
  return useSyncExternalStore(
    (onChange) =>
      queryClient.getQueryCache().subscribe(({ type }) => {
        // the rest is about observers coming and going, which never changes the session
        if (type === "added" || type === "removed" || type === "updated") onChange()
      }),
    () => viewerIdOf(queryClient.getQueryData(authKeys.session())),
  )
}
