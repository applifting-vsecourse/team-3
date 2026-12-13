import { ALL_LOCALITIES_SLUG } from "@/lib/catalog/localityOptions"

import { usePickCounts } from "@/features/events/hooks/usePickCounts"
import { offeredPickTabs } from "@/features/events/lib/eventsPage"
import {
  isAllEvents,
  pickSearch,
  withPicksOkoli,
  type EventsSearch,
} from "@/features/events/lib/eventsSearch"
import { pickOptionDescription } from "@/features/events/lib/quickPickCopy"

type Options = {
  urlSearch: EventsSearch
  /** The locality as shown, also the visitor's default the URL leaves out. */
  lokalita: string | undefined
  now: Date
  isSignedIn: boolean
  hasCenter: boolean
  localityName: string | undefined
}

/** „Rychlé filtry“: the picks offered here, each with what it shows and how many events. */
export function useQuickPickOptions({ urlSearch, lokalita, now, ...options }: Options) {
  const tabs = offeredPickTabs(options.isSignedIn, options.hasCenter)
  const counts = usePickCounts(
    tabs.map(({ pick }) => withPicksOkoli({ ...pickSearch(pick, urlSearch, now), lokalita }, now)),
    { isEnabled: lokalita !== undefined },
  )
  // nothing in any tab: every one would say „0“ while the list and the landing page show the
  // nearest events, so the tabs go without a count. Only when all are 0: „Tady chybíš“ and
  // „Kousek od tebe“ reach +10 km and may hold events the locality hasn't
  const isLocalityEmpty = counts.length > 0 && counts.every((count) => count === 0)
  const pickOptions = tabs.map(({ pick, label }, index) => ({
    pick,
    label,
    description: pickOptionDescription(pick, {
      localityName: options.localityName,
      isWholeCountry: lokalita === ALL_LOCALITIES_SLUG,
      okoli: urlSearch.okoli,
      now,
    }),
    count: isLocalityEmpty ? undefined : counts[index],
  }))
  return {
    pickOptions,
    // the pick on, „Všechny akce“ (undefined), or none after a hand-changed filter (null)
    activePick: urlSearch.vyber ?? (isAllEvents(urlSearch) ? undefined : null),
    // a pick whose option is not offered (no centre for „Kousek od tebe“) adds no sentence
    offeredPick: tabs.some(({ pick }) => pick !== undefined && pick === urlSearch.vyber)
      ? urlSearch.vyber
      : undefined,
  }
}
