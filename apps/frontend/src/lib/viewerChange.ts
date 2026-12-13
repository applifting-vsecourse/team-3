import type { QueryClient } from "@tanstack/react-query"

import { authKeys } from "@/lib/auth-keys"
import { dropViewerScopedLists } from "@/lib/dropViewerScopedLists"

const CHANNEL = "hobbyhub-auth"
// this tab's own message comes back to its listener (another BroadcastChannel object): ignored
const TAB_ID = Math.random().toString(36).slice(2)

/**
 * Tells the app's other tabs the account changed here (signed in, out, deleted): they read the
 * session again at once instead of showing the previous person for up to 30 s (QA-A294, as
 * GitHub's „You signed in with another tab“).
 */
export function announceViewerChange(): void {
  if (typeof BroadcastChannel === "undefined") return
  const channel = new BroadcastChannel(CHANNEL)
  channel.postMessage({ from: TAB_ID })
  channel.close()
}

export const viewerIdOf = (data: unknown): string | null =>
  (data as { user?: { id?: string } } | null | undefined)?.user?.id ?? null

/**
 * Whenever the session turns out to be someone else's (A → B, A → nobody, nobody → B), however
 * it was found out — this tab's sign-in, another tab's, a 401 — the lists with the previous
 * viewer's tags go (QA-A294; the sign-in and sign-out mutations drop them too). Listens to the
 * other tabs as well. Returns the unsubscribe.
 */
export function watchViewer(queryClient: QueryClient): () => void {
  const sessionHash = JSON.stringify(authKeys.session())
  // undefined: not known yet, so the first answer is no change
  const cached = queryClient.getQueryData(authKeys.session())
  let known: string | null | undefined = cached === undefined ? undefined : viewerIdOf(cached)
  const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
    if (event.type !== "updated" || event.query.queryHash !== sessionHash) return
    if (event.query.state.status !== "success") return
    const viewerId = viewerIdOf(event.query.state.data)
    if (known !== undefined && viewerId !== known) dropViewerScopedLists(queryClient)
    known = viewerId
  })
  const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CHANNEL)
  if (channel) {
    channel.onmessage = (event: MessageEvent<{ from?: string }>) => {
      // this tab read its own session already (review #697)
      if (event.data.from === TAB_ID) return
      void queryClient.invalidateQueries({ queryKey: authKeys.session() })
    }
  }
  return () => {
    unsubscribe()
    channel?.close()
  }
}
