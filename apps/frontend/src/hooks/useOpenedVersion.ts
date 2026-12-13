import { useState } from "react"

/**
 * The version (`updatedAt`) an edit form opened with (QA-A266, QA-A434, review #704): kept while
 * the live query refreshes — after a 409, or on returning to the tab — so a second „Uložit“ is
 * refused again instead of overwriting the other admin's change. `renew()` after a save of our
 * own takes the next version the query brings, not the one just saved over.
 */
export function useOpenedVersion(current: Date | undefined): {
  opened: Date | undefined
  renew: () => void
} {
  const [state, setState] = useState<{ opened?: Date; savedOver?: Date }>({ opened: current })
  const isNext = current !== undefined && current.getTime() !== state.savedOver?.getTime()
  // the first (or next) version known, once the query has one (an update while rendering)
  if (state.opened === undefined && isNext) setState({ opened: current })
  return {
    opened: state.opened,
    renew: () => setState(({ opened }) => ({ savedOver: opened })),
  }
}
