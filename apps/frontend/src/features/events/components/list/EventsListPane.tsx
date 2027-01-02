import type { useEventsPage } from "@/features/events/hooks/useEventsPage"
import { PAST_TERM } from "@/features/events/lib/eventsSearch"

import { EmptyEvents } from "./EmptyEvents"
import { EventList } from "./EventList"
import { ListPanel } from "./ListPanel"
import { NearestBeyond } from "./NearestBeyond"
import { SortMenu } from "./SortMenu"

type EventsListPaneProps = {
  page: ReturnType<typeof useEventsPage>
  isDesktop: boolean
  hasSearchRow: boolean
  /** A signed-in phone has „Založit akci“ floating over the sheet's bottom right corner. */
  hasFloatingAction: boolean
  onPeekHeightChange: (height: number) => void
}

/** The list: a sheet over the map on a phone, a column beside it on desktop. */
export function EventsListPane({ page, isDesktop, ...props }: EventsListPaneProps) {
  const { search, list, panelSnap, selectedEvent } = page
  const isPast = search.termin === PAST_TERM
  // desktop: the selected pin's card stays marked in the list
  const highlightedId = page.highlightedId ?? selectedEvent?.id
  // lowered sheet: what is below its edge is out of the Tab order
  const inertAfter = isDesktop || panelSnap === "list" ? undefined : panelSnap === "map" ? 0 : 1
  return (
    <ListPanel
      snap={panelSnap}
      onSnapChange={page.setPanelSnap}
      scrollResetKey={JSON.stringify(search)}
      onVisibleHeightChange={props.onPeekHeightChange}
      isHidden={selectedEvent !== undefined}
      hasSearchRow={props.hasSearchRow}
    >
      <EventList
        events={list.events ?? []}
        hasMore={list.hasMore}
        onLoadMore={list.loadMore}
        isLoadingMore={list.isLoadingMore}
        hasLoadMoreFailed={list.hasLoadMoreFailed}
        isLoading={list.isPending}
        error={list.error}
        // only the lowered sheet ends under the floating button; the pulled-up list and
        // desktop stay as they are
        isUnderFloatingAction={props.hasFloatingAction && !isDesktop && panelSnap !== "list"}
        // Only the error state offers a retry; refocusing the tab refetches.
        onRetry={list.retry}
        highlightedId={highlightedId}
        onHighlight={page.setHighlightedId}
        onClearFilters={page.clear}
        clearFiltersLabel={page.clearLabel}
        sortControl={
          <SortMenu
            value={page.sort}
            isDistanceAvailable={Boolean(page.center)}
            isPast={isPast}
            // the order okolí implies stays out of the URL
            onChange={(razeni) =>
              page.navigation.setSearch({
                razeni: razeni === (search.okoli ? "vzdalenost" : "termin") ? undefined : razeni,
              })
            }
          />
        }
        isDistanceShown={page.isDistanceShown}
        isPast={isPast}
        after={
          list.isListShort ? (
            <NearestBeyond
              events={list.nearest.events}
              shown={list.listedIds}
              highlightedId={highlightedId}
              onHighlight={page.setHighlightedId}
            />
          ) : null
        }
        empty={
          <EmptyEvents
            search={search}
            catalog={list.catalog}
            isVisitor={page.isVisitor}
            onSearchChange={page.navigation.setSearch}
            nearest={list.nearest}
            inertAfter={inertAfter}
            highlightedId={highlightedId}
            onHighlight={page.setHighlightedId}
          />
        }
        inertAfter={inertAfter}
      />
    </ListPanel>
  )
}
