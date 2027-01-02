/** How many windows (`DialogContent`) are open right now, and who wants to know. */
let openCount = 0
const listeners = new Set<() => void>()

/** Called by a window when it opens; what it returns, when it is gone. */
export function markWindowOpen(): () => void {
  openCount += 1
  return () => {
    openCount -= 1
    for (const listener of listeners) listener()
  }
}

export const isWindowOpen = () => openCount > 0

export function subscribeToWindows(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
