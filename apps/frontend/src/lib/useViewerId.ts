import { skipToken, useQuery } from "@tanstack/react-query"

import { authKeys } from "@/lib/auth-keys"
import { viewerIdOf } from "@/lib/viewerChange"

/**
 * The signed-in user's id from the session the app has already loaded, null for a visitor: for a
 * feature that may not import auth (the cards' bookmark, #80). It only reads the cache, it never
 * fetches – the root route loads the session.
 */
export function useViewerId(): string | null {
  const { data } = useQuery({
    queryKey: authKeys.session(),
    queryFn: skipToken,
    select: viewerIdOf,
  })
  return data ?? null
}
