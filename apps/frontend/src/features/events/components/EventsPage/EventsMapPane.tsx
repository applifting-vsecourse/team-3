import type { CSSProperties } from "react"

import { ALL_LOCALITIES_SLUG } from "@/lib/catalog/localityOptions"
import { cn } from "@/lib/utils"

import { EventMapPreview } from "@/features/events/components/EventMapPreview"
import { EventsMap } from "@/features/events/components/EventsMap"
import type { useEventsPage } from "@/features/events/hooks/useEventsPage"
import { PAST_TERM } from "@/features/events/lib/eventsSearch"

// Celé Česko, and until the locality is known: the whole country in view
const CZECHIA_CENTER = { lat: 49.8, lng: 15.5, zoom: 7 }

type EventsMapPaneProps = {
  page: ReturnType<typeof useEventsPage>
  isDesktop: boolean
  /** Phone: what covers the map's bottom, the list sheet or the preview in its place. */
  bottomInset: number
  /** Phone: the search and chips float over the map's top. */
  topInset: number
}

/**
 * The map, mounted once and never unmounted, so pulling the phone's list up and down keeps its
 * position. Under the pulled-up list it is hidden, and inert keeps it out of the Tab order.
 */
export function EventsMapPane({ page, isDesktop, bottomInset, topInset }: EventsMapPaneProps) {
  const { search, selectedEvent } = page
  const isVisible = isDesktop || page.panelSnap !== "list"
  const isPast = search.termin === PAST_TERM
  return (
    <div
      aria-hidden={!isVisible}
      inert={!isVisible}
      // phone: the OSM attribution sits bottom right just above the closed list sheet, or above
      // the preview that took its place, instead of hiding under it (! as leaflet.css isn't layered)
      style={
        isDesktop ? undefined : ({ "--map-bottom-inset": `${bottomInset}px` } as CSSProperties)
      }
      className={cn(
        "absolute inset-0 md:static md:min-w-0 md:flex-1 md:py-8",
        !isDesktop && "[&_.leaflet-bottom]:bottom-(--map-bottom-inset)!",
      )}
    >
      <div className="relative size-full overflow-hidden md:rounded-2xl md:border md:border-card-border">
        <EventsMap
          events={page.list.shownEvents}
          fitKey={page.list.fitKey}
          highlightedId={page.highlightedId}
          selectedId={selectedEvent?.id}
          onSelect={page.setSelectedId}
          area={page.area}
          onAreaSearch={page.navigation.searchArea}
          center={
            search.lokalita === ALL_LOCALITIES_SLUG
              ? CZECHIA_CENTER
              : (page.locality ?? CZECHIA_CENTER)
          }
          topInset={isDesktop ? 0 : topInset}
          hasZoomControl={isDesktop}
          isPast={isPast}
        />
        {selectedEvent && isDesktop ? (
          <EventMapPreview
            event={selectedEvent}
            isDesktop
            isPast={isPast}
          />
        ) : null}
      </div>
    </div>
  )
}
