import type { Ref } from "react"

import { localityDefault } from "@/hooks/useLocality"
import { cn } from "@/lib/utils"

import { EventFilters } from "@/features/events/components/EventFilters"
import { EventSearch } from "@/features/events/components/EventSearch"
import { QuickPickFilter } from "@/features/events/components/QuickPickFilter"
import type { useEventsPage } from "@/features/events/hooks/useEventsPage"

type EventsFilterBarProps = {
  /** The page measures the bar: on a phone the map's controls go under it. */
  ref: Ref<HTMLDivElement>
  page: ReturnType<typeof useEventsPage>
  isDesktop: boolean
  /** Phone: the search row above the chips, opened from the header. */
  hasSearchRow: boolean
  isSearchJustOpened: boolean
}

/** The search and the filter chips: over the map's top on a phone, above list and map on desktop. */
export function EventsFilterBar({ ref, page, isDesktop, ...props }: EventsFilterBarProps) {
  const { navigation } = page
  const isListExpanded = page.panelSnap === "list"
  const searchField = (isAutoFocused = false) => (
    <EventSearch
      value={page.search.q}
      onChange={(q) => navigation.setSearch({ q })}
      isAutoFocused={isAutoFocused}
    />
  )
  return (
    <div
      ref={ref}
      className={cn(
        // mobile: chips over the map, or a bar above the pulled-up list
        "absolute inset-x-0 top-0 z-20",
        // pb-1: the bar reaches the sheet below it (top-16), no strip of map between
        isListExpanded && "border-b border-border bg-background pb-1",
        // desktop: no hairline under the bar, the list and the map start below it; on the
        // 1200 grid like the band
        "md:static md:mx-auto md:w-full md:max-w-7xl md:border-b-0 md:bg-background",
      )}
    >
      {props.hasSearchRow ? (
        <div className="px-4 pt-3 md:hidden">{searchField(props.isSearchJustOpened)}</div>
      ) : null}
      <EventFilters
        search={page.search}
        catalog={page.list.catalog}
        onChange={navigation.setSearch}
        onLocalityChange={navigation.pickLocality}
        onClearAll={page.clear}
        clearAllLabel={page.clearLabel}
        localityDefault={localityDefault(
          page.shownLocality,
          navigation.clearLocality,
          navigation.pickLocality,
        )}
        isFloating={!isDesktop && !isListExpanded}
        searchControl={isDesktop ? searchField() : undefined}
        quickPicks={
          <QuickPickFilter
            options={page.picks.pickOptions}
            value={page.picks.activePick}
            onSelect={navigation.selectPick}
          />
        }
        // Chips scroll sideways on a phone without a visible scrollbar; on desktop they wrap
        // instead, so nothing is cut off at ~1150 px
        className="[scrollbar-width:none] overflow-x-auto px-4 py-3 md:flex-wrap md:overflow-visible md:px-10 [&::-webkit-scrollbar]:hidden"
      />
    </div>
  )
}
