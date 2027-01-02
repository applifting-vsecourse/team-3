import { useState } from "react"
import { createFileRoute } from "@tanstack/react-router"
import { Map as MapIcon } from "lucide-react"

import { AppHeader } from "@/app/AppHeader"
import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { Button } from "@/components/ui/button"
import { useElementHeight } from "@/hooks/useElementHeight"
import { DESKTOP_QUERY, useMediaQuery } from "@/hooks/useMediaQuery"

import { useSession } from "@/features/auth/hooks/useSession"
import { CreateEventButton } from "@/features/events/components/list/CreateEventButton"
import { EventMapPreview } from "@/features/events/components/list/EventMapPreview"
import { EventsFilterBar } from "@/features/events/components/list/EventsFilterBar"
import { EventsListPane } from "@/features/events/components/list/EventsListPane"
import { EventsMapPane } from "@/features/events/components/list/EventsMapPane"
import { SearchToggle } from "@/features/events/components/list/SearchToggle"
import { EventsViewerContext } from "@/features/events/hooks/useEvents"
import { useEventsPage } from "@/features/events/hooks/useEventsPage"
import { eventsSearchSchema, PAST_TERM } from "@/features/events/lib/eventsSearch"

export const Route = createFileRoute("/akce")({
  component: EventsPage,
  validateSearch: eventsSearchSchema,
})

/**
 * The events in a list and on a map. The map is mounted once and never unmounted, so pulling the
 * mobile list up and down keeps its position; the filters live in the URL, so they survive it too.
 */
function EventsPage() {
  const session = useSession()
  const page = useEventsPage(
    Route.useSearch(),
    session.isPending ? undefined : (session.user?.id ?? null),
  )
  const { search, selectedEvent } = page
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const [overlayRef, overlayHeight] = useElementHeight<HTMLDivElement>()
  const [panelPeekHeight, setPanelPeekHeight] = useState(0)
  // phone: the preview hides the list sheet and covers the map's bottom instead
  const [previewCover, setPreviewCover] = useState(0)
  const isPast = search.termin === PAST_TERM
  // phone: the header's „Hledat“ opens the search above the chips; a search in the URL keeps it
  // open, so closing it also ends the search
  const [isSearchOpened, setIsSearchOpened] = useState(false)
  const hasSearchRow = !isDesktop && (isSearchOpened || search.q !== undefined)
  const toggleSearch = () => {
    setIsSearchOpened(!hasSearchRow)
    if (hasSearchRow && search.q !== undefined) page.navigation.setSearch({ q: undefined })
  }
  const isPreviewOnPhone = selectedEvent !== undefined && !isDesktop

  return (
    // the quick picks' personal parts differ per user: their cache too
    <EventsViewerContext value={session.user?.id ?? null}>
      <Seo title="Akce" />
      <AppHeader
        screenAction={
          <SearchToggle
            isOpen={hasSearchRow}
            onToggle={toggleSearch}
          />
        }
      />
      {/* the band and its H1 belong to main, as on every page; desktop: main takes exactly the
          rest of the viewport (basis-0 + min-h-0) */}
      <main className="flex flex-1 flex-col md:min-h-0 md:basis-0">
        <PageBand
          variant="section"
          title={page.title}
          // a signed-in user's way to found one, as „Založit skupinu“ on /skupiny
          action={session.user ? <CreateEventButton placement="band" /> : undefined}
          description={page.line}
        />
        {/* Desktop: the rest under the band, the list scrolls on its own and the map fills the
            height beside it. clip, not hidden: a hidden overflow is still a scroll box, and focus
            moving to the pulled-up list's handle scrolled it by the sheet's 32 px tail, half
            under the filters */}
        <div className="relative flex flex-1 flex-col overflow-clip md:min-h-0 md:basis-0">
          <EventsFilterBar
            ref={overlayRef}
            page={page}
            isDesktop={isDesktop}
            hasSearchRow={hasSearchRow}
            isSearchJustOpened={isSearchOpened}
          />
          <div className="flex flex-1 md:mx-auto md:min-h-0 md:w-full md:max-w-7xl md:gap-8 md:px-10">
            <EventsListPane
              page={page}
              isDesktop={isDesktop}
              hasSearchRow={hasSearchRow}
              hasFloatingAction={Boolean(session.user)}
              onPeekHeightChange={setPanelPeekHeight}
            />
            <EventsMapPane
              page={page}
              isDesktop={isDesktop}
              bottomInset={selectedEvent ? previewCover : panelPeekHeight}
              topInset={overlayHeight}
            />
          </div>
          {isPreviewOnPhone ? (
            <EventMapPreview
              event={selectedEvent}
              isDesktop={false}
              onCoverChange={setPreviewCover}
              isPast={isPast}
            />
          ) : null}
          {/* a phone floats „Založit akci“ bottom right, out of the way of an open preview */}
          {session.user && !isPreviewOnPhone ? <CreateEventButton placement="floating" /> : null}
          {page.panelSnap === "list" ? (
            // „Mapa“ over the pulled-up list
            <Button
              variant="outline"
              onClick={() => page.setPanelSnap("peek")}
              className="absolute bottom-4 left-4 z-20 h-11 bg-background shadow-md md:hidden"
            >
              <MapIcon />
              Mapa
            </Button>
          ) : null}
        </div>
      </main>
    </EventsViewerContext>
  )
}
