import { useEffect, useEffectEvent } from "react"

import { pageToReturnTo, type LoadedPage } from "@/features/admin/lib/pageToReturnTo"

/**
 * Leaves a page past the end for the last one that has rows. An effect, because only the answer
 * says how many pages there are. `page` is undefined until the answer for the current address
 * is here: a placeholder still belongs to the previous one. True while it is leaving.
 */
export function useBackToLastPage(
  page: LoadedPage | undefined,
  goToPage: (strana: number | undefined) => void,
): boolean {
  const goBack = useEffectEvent(goToPage)
  const target = page && pageToReturnTo(page)
  const total = page?.total
  const current = page?.page
  useEffect(() => {
    // the first page has no number in the URL; `total` and `current` are dependencies so that
    // another answer past the end leaves again, also for the same target
    if (target !== undefined) goBack(target === 1 ? undefined : target)
  }, [target, total, current])
  return target !== undefined
}
