import { useEffect, useMemo, useState, type CSSProperties } from "react"
import { createFileRoute } from "@tanstack/react-router"
import { Map as MapIcon, Search } from "lucide-react"

import { AppHeader } from "@/app/AppHeader"
import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { Button } from "@/components/ui/button"
import { useElementHeight } from "@/hooks/useElementHeight"
import { localityDefault, useLocality } from "@/hooks/useLocality"
import { DESKTOP_QUERY, useMediaQuery } from "@/hooks/useMediaQuery"
import { ALL_LOCALITIES_SLUG } from "@/lib/catalog/localityOptions"
import { cn } from "@/lib/utils"

import { useSession } from "@/features/auth/hooks/useSession"
import { CreateEventButton } from "@/features/events/components/list/CreateEventButton"
import { EmptyEvents } from "@/features/events/components/list/EmptyEvents"
import { EventFilters } from "@/features/events/components/list/EventFilters"
import { EventList } from "@/features/events/components/list/EventList"
import { EventMapPreview } from "@/features/events/components/list/EventMapPreview"
import { EventSearch } from "@/features/events/components/list/EventSearch"
import { EventsMap } from "@/features/events/components/list/EventsMap"
import { ListPanel, type PanelSnap } from "@/features/events/components/list/ListPanel"
import { NearestBeyond, SHORT_LIST } from "@/features/events/components/list/NearestBeyond"
import { QuickPickFilter } from "@/features/events/components/list/QuickPickFilter"
import { SortMenu } from "@/features/events/components/list/SortMenu"
import {
  EventsViewerContext,
  useEventPages,
  useNearestEvents,
} from "@/features/events/hooks/useEvents"
import { usePickCounts } from "@/features/events/hooks/usePickCounts"
import {
  effectiveSort,
  eventsSearchSchema,
  hasActiveFilters,
  hasFiltersBeyondPick,
  isAllEvents,
  localityCenter,
  PAST_TERM,
  PICK_DESCRIPTION_SIGNED_IN,
  PICK_DESCRIPTIONS,
  PICK_LABELS,
  pickPatch,
  PICKS,
  pickSearch,
  toMapArea,
  toOblast,
  WHOLE_COUNTRY,
  withPickFilters,
  withPicksOkoli,
  type EventsSearch,
  type Okoli,
  type QuickPick,
} from "@/features/events/lib/eventsSearch"
import { pickOptionDescription } from "@/features/events/lib/quickPickCopy"

// DESIGN.md › Quick picks, in this order (Figma A-02rd)
const PICK_TABS: { pick: QuickPick | undefined; label: string }[] = [
  { pick: undefined, label: "Všechny akce" },
  ...PICKS.map((pick) => ({ pick, label: PICK_LABELS[pick] })),
]

// Celé Česko, and until the locality is known: the whole country in view
const CZECHIA_CENTER = { lat: 49.8, lng: 15.5, zoom: 7 }

export const Route = createFileRoute("/akce")({
  component: EventsPage,
  validateSearch: eventsSearchSchema,
})

/**
 * Figma A-02 (mobile) and A-02d (desktop). The map is mounted once and never
 * unmounted, so pulling the mobile list up and down keeps its position; the
 * filters live in the URL, so they survive it too.
 */
function EventsPage() {
  const urlSearch = Route.useSearch()
  // one moment for the page: „Tento víkend“ and the picks' dates don't shift while it is open
  const now = useMemo(() => new Date(), [])
  const navigate = Route.useNavigate()
  const session = useSession()
  const shownLocality = useLocality(
    urlSearch.lokalita,
    session.isPending ? undefined : (session.user?.id ?? null),
  )
  // the filters as shown: the visitor's default locality (#55) when the URL has none, and the
  // okolí a quick pick turns on by itself, which the URL leaves out (#328)
  const search = withPicksOkoli(
    withPickFilters({ ...urlSearch, lokalita: shownLocality.slug }, now),
    now,
  )
  const { events, catalog, isPending, error, retry, isPlaceholderData, ...more } = useEventPages(
    search,
    {
      // nothing for all of Czechia first while the default locality loads
      isEnabled: shownLocality.slug !== undefined,
    },
  )
  // an empty list shows the nearest events instead (#299): only then are they fetched
  const isListEmpty = !isPending && !error && events?.length === 0
  // …and a short one has them under it (QA-A004): never under the past, nor while more can load
  const isListShort =
    !isPending &&
    !error &&
    search.termin !== PAST_TERM &&
    !more.hasMore &&
    events !== undefined &&
    events.length > 0 &&
    events.length < SHORT_LIST
  const nearest = useNearestEvents(search, { isEnabled: isListEmpty || isListShort })
  const listedIds = new Set((events ?? []).map((event) => event.id))
  const beyond = isListShort
    ? (nearest.events ?? []).filter((event) => !listedIds.has(event.id))
    : []
  // the map shows what the list shows: the nearest events when the locality has none, or below
  const shownEvents = (isListEmpty ? nearest.events : [...(events ?? []), ...beyond]) ?? []
  // the map fits to the search, not to the pins: „Načíst další“ or a refetch leaves a map the
  // user moved alone (QA-A280); the list arriving, the nearest instead of it, or the nearest
  // under it is a new view. Without pins the pins decide as before: the default locality
  // loading is no new view of an empty map
  const shownFitKey =
    shownEvents.length > 0
      ? [JSON.stringify(search), isListEmpty ? "nearest" : "list", beyond.length > 0].join("|")
      : undefined
  // …and while the previous filters' events stay on screen, so does their key: the map fits to
  // the new search once its events are there, not to the old pins (React's „storing
  // information from previous renders“)
  const [fitKey, setFitKey] = useState(shownFitKey)
  if (!isPlaceholderData && fitKey !== shownFitKey) setFitKey(shownFitKey)
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const [overlayRef, overlayHeight] = useElementHeight<HTMLDivElement>()
  const [panelSnap, setPanelSnap] = useState<PanelSnap>("peek")
  const isListExpanded = panelSnap === "list"
  const [highlightedId, setHighlightedId] = useState<string>()
  // the tapped pin's event (#56); gone with the filters that showed it
  const [selectedId, setSelectedId] = useState<string>()
  const selectedEvent = shownEvents.find((event) => event.id === selectedId)
  const area = toMapArea(search.oblast)
  const [panelPeekHeight, setPanelPeekHeight] = useState(0)
  // phone: the preview hides the list sheet and covers the map's bottom instead (review #276)
  const [previewCover, setPreviewCover] = useState(0)
  const mapBottomInset = selectedEvent ? previewCover : panelPeekHeight
  const locality = catalog?.localities.find((l) => l.slug === search.lokalita)
  const isMapVisible = isDesktop || !isListExpanded
  // Proběhlé (#61, Figma A-02h): the events that are over, newest first, with past cards and pins
  const isPast = search.termin === PAST_TERM
  const which = isPast ? "Proběhlé" : "Nadcházející"
  // the range the list really covers (QA-14): an okolí, also the one a pick turns on by itself,
  // reaches past the locality, so the line says so rather than „v lokalitě X“ alone; all of
  // Czechia from the locality (#327) is no okolí, the locality comes with the order
  const isWholeCountry = search.okoli === WHOLE_COUNTRY
  const where = !locality
    ? ""
    : isWholeCountry
      ? "v celém Česku"
      : `v lokalitě ${locality.name}${search.okoli ? ` a okolí do ${search.okoli} km` : ""}`
  // lowered sheet: what is below its edge is out of the Tab order
  const listInertAfter = isDesktop || isListExpanded ? undefined : panelSnap === "map" ? 0 : 1

  // Escape closes the preview, like a tap into the map — unless it closed an open panel or
  // menu first (the kit's layers prevent the default of the Escape they handle)
  useEffect(() => {
    if (!selectedEvent) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) setSelectedId(undefined)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [selectedEvent])

  // replace: changing a filter shouldn't fill the back button with filter states
  // A filter only, nothing remembered: e.g. „… v celém Česku“ from an empty list widens it
  // this once (review #274). A locality replaces the searched area (and the other way round).
  // Changing a filter the quick pick set leaves the pick (Figma A-02d, #250), the pick's okolí
  // stays out of the URL otherwise (#328). Any change closes the map preview, or
  // Praha → Brno → Praha would open it again by itself (review #276).
  const setSearch = (patch: Partial<EventsSearch>) => {
    setSelectedId(undefined)
    const withArea = patch.lokalita !== undefined ? { ...patch, oblast: undefined } : patch
    const withPick = pickPatch(urlSearch, withArea, now)
    void navigate({ search: (prev) => ({ ...prev, ...withPick }), replace: true })
  }
  // a pick in „Rychlé filtry“: the locality and okolí stay, the other filters give way to the pick's
  const selectPick = (pick: QuickPick | undefined) => {
    setSelectedId(undefined)
    void navigate({ search: pickSearch(pick, urlSearch, now), replace: true })
  }
  // a pick in the locality chip: remembered in this browser (#55), with its okolí (#57)
  const pickLocality = (lokalita: string, okoli?: Okoli) => {
    shownLocality.pick(lokalita)
    setSearch({ lokalita, okoli })
  }
  // also the remembered locality: back to the visitor's default (#55); with a pick back to
  // the pick as it was chosen (Figma A-02d)
  const clearFilters = () => {
    setSelectedId(undefined)
    shownLocality.forget()
    void navigate({
      search: urlSearch.vyber ? pickSearch(urlSearch.vyber, {}, now) : {},
      replace: true,
    })
  }
  const hasOwnFilters =
    (urlSearch.vyber ? hasFiltersBeyondPick(urlSearch, now) : hasActiveFilters(urlSearch)) ||
    shownLocality.isPicked
  // only a quick pick is on: its chips light up too, so there must be a way out of it —
  // „Zrušit rychlý výběr“ goes to „Všechny akce“, the locality and an okolí set by hand stay
  const isPickOnly = Boolean(urlSearch.vyber) && !hasOwnFilters
  const canClear = hasOwnFilters || isPickOnly
  const clear = isPickOnly ? () => selectPick(undefined) : clearFilters
  const clearLabel = isPickOnly ? "Zrušit rychlý výběr" : undefined
  // the order and the distances need the chosen locality's centre (#57)
  const center = catalog ? localityCenter(search, catalog) : undefined
  const sort = catalog ? effectiveSort(search, catalog) : "termin"
  // the order the cards are in: all of Czechia from the locality (#327) says nearest first only
  // when the sort is by distance, soonest first it says nothing; Proběhlé with an okolí go
  // nearest first (QA-A155), otherwise newest first
  const order =
    isWholeCountry && sort === "vzdalenost" && locality
      ? `, nejbližší k lokalitě ${locality.name} první`
      : !isPast
        ? ""
        : sort === "vzdalenost"
          ? ", nejbližší první"
          : ", od nejnovější"
  // with okolí, or ordered by distance: an order the cards don't explain looks random (review #279)
  const isDistanceShown = Boolean(center) && (search.okoli !== undefined || sort === "vzdalenost")
  // the quick picks (#250): „Podle tvých zájmů“ for a signed-in user, „Kousek od tebe“ with a
  // centre to measure from (Figma A-02 · celé Česko has none)
  const tabs = PICK_TABS.filter(
    ({ pick }) =>
      (pick !== "podle-zajmu" || Boolean(session.user)) &&
      (pick !== "kousek-od-tebe" || Boolean(center)),
  )
  const counts = usePickCounts(
    tabs.map(({ pick }) =>
      withPicksOkoli({ ...pickSearch(pick, urlSearch, now), lokalita: search.lokalita }, now),
    ),
    { isEnabled: shownLocality.slug !== undefined },
  )
  // nothing in any tab: every one would say „0“ while the list (EmptyEvents) and the landing page
  // show the nearest events — the tabs then go without a count (#469). Only when all are 0:
  // „Tady chybíš“ and „Kousek od tebe“ reach +10 km and may hold events the locality hasn't
  const isLocalityEmpty = counts.length > 0 && counts.every((count) => count === 0)
  // „Rychlé filtry“ (#349): the pick on, „Všechny akce“ (undefined), or none after a hand-changed
  // filter (null)
  const activePick = urlSearch.vyber ?? (isAllEvents(urlSearch) ? undefined : null)
  // a pick whose option is not offered (no centre for „Kousek od tebe“) adds no sentence
  const isPickOffered = tabs.some(({ pick }) => pick !== undefined && pick === urlSearch.vyber)
  const pickOptions = tabs.map(({ pick, label }, index) => ({
    pick,
    label,
    description: pickOptionDescription(pick, {
      localityName: locality?.name,
      isWholeCountry: search.lokalita === ALL_LOCALITIES_SLUG,
      okoli: urlSearch.okoli,
      now,
    }),
    count: isLocalityEmpty ? undefined : counts[index],
  }))
  const title = urlSearch.vyber
    ? (PICK_TABS.find(({ pick }) => pick === urlSearch.vyber)?.label ?? "Akce")
    : isAllEvents(urlSearch)
      ? "Akce"
      : "Akce podle tvých filtrů"
  // phone: the header's „Hledat“ opens the search above the chips; a search in the URL keeps
  // it open, so closing it also ends the search (review #279)
  const [isSearchOpened, setIsSearchOpened] = useState(false)
  const hasSearchRow = !isDesktop && (isSearchOpened || search.q !== undefined)
  const searchField = (isAutoFocused = false) => (
    <EventSearch
      value={search.q}
      onChange={(q) => setSearch({ q })}
      isAutoFocused={isAutoFocused}
    />
  )
  // „Zrušit výběr“ in the locality panel: back to the default, the other filters stay
  const clearLocality = () => {
    setSelectedId(undefined)
    shownLocality.forget()
    void navigate({
      search: (prev) => ({ ...prev, lokalita: undefined, oblast: undefined, okoli: undefined }),
      replace: true,
    })
  }

  return (
    // the quick picks' personal parts differ per user: their cache too (#250)
    <EventsViewerContext value={session.user?.id ?? null}>
      <Seo title="Akce" />
      <AppHeader
        screenAction={
          // Figma A-02: the magnifier in the phone's header (#57)
          <Button
            variant="ghost"
            aria-expanded={hasSearchRow}
            onClick={() => {
              if (!hasSearchRow) {
                setIsSearchOpened(true)
                return
              }
              setIsSearchOpened(false)
              if (search.q !== undefined) setSearch({ q: undefined })
            }}
            // under 380 px only the magnifier: with the bell (#86) the label needs 369 px, at 320 px
            // the page scrolled sideways (review #398); the word stays the button's name
            className="h-10 gap-1.5 px-2 max-[379px]:w-10"
          >
            <Search />
            <span className="max-[379px]:sr-only">Hledat</span>
          </Button>
        }
      />
      {/* the band and its H1 belong to main, as on every page; desktop: main takes exactly the
          rest of the viewport (basis-0 + min-h-0) */}
      <main className="flex flex-1 flex-col md:min-h-0 md:basis-0">
        {/* Figma A-02d: „Akce v Praze 3“ needs the locality in the locative, which the catalog
            does not have; the line under the title names it in the nominative. The quick picks
            were tabs on the band's edge (#250) until nobody noticed them: now they are the first
            chip of the filters (#349, Figma A-02rd) */}
        <PageBand
          variant="section"
          title={title}
          // a signed-in user's way to found one, as „Založit skupinu“ on /skupiny (PO 26. 11.)
          action={session.user ? <CreateEventButton placement="band" /> : undefined}
          description={`${
            area
              ? `${which} akce ve výřezu mapy${order}.`
              : search.lokalita === ALL_LOCALITIES_SLUG
                ? `${which} akce v celém Česku${order}.`
                : locality
                  ? // a guess says where it comes from (Figma A-02d, #299)
                    `${which} akce ${where}${order}.${shownLocality.source === "ip" ? " Lokalitu odhadujeme podle připojení." : ""}`
                  : // the line keeps its place until the catalog names the locality
                    " "
          }${
            // what the pick adds, so „Tady chybíš“ here and on the landing page read the same (QA-01)
            urlSearch.vyber && isPickOffered
              ? ` ${PICK_DESCRIPTIONS[urlSearch.vyber]}${
                  session.user && PICK_DESCRIPTION_SIGNED_IN[urlSearch.vyber]
                    ? ` ${PICK_DESCRIPTION_SIGNED_IN[urlSearch.vyber]}`
                    : ""
                }`
              : ""
          }`}
        />
        {/* Desktop: the rest under the band, the list scrolls on its own and the map fills
              the height beside it.
              clip, not hidden: a hidden overflow is still a scroll box, and focus moving to the
              pulled-up list's handle scrolled it by the sheet's 32 px tail, half under the
              filters (QA-08) */}
        <div className="relative flex flex-1 flex-col overflow-clip md:min-h-0 md:basis-0">
          <div
            // on a phone it floats over the map's top: „Hledat v této oblasti“ goes under it
            ref={overlayRef}
            className={cn(
              // mobile: chips over the map, or a bar above the pulled-up list
              "absolute inset-x-0 top-0 z-20",
              // pb-1: the bar reaches the sheet below it (top-16), no strip of map between
              isListExpanded && "border-b border-border bg-background pb-1",
              // desktop: no hairline under the bar, the list and the map start below it; on the
              // 1200 grid like the band (Figma A-02d)
              "md:static md:mx-auto md:w-full md:max-w-7xl md:border-b-0 md:bg-background",
            )}
          >
            {hasSearchRow ? (
              <div className="px-4 pt-3 md:hidden">{searchField(isSearchOpened)}</div>
            ) : null}
            <EventFilters
              search={search}
              catalog={catalog}
              onChange={setSearch}
              onLocalityChange={pickLocality}
              onClearAll={canClear ? clear : undefined}
              clearAllLabel={clearLabel}
              localityDefault={localityDefault(shownLocality, clearLocality, pickLocality)}
              isFloating={!isDesktop && !isListExpanded}
              searchControl={isDesktop ? searchField() : undefined}
              quickPicks={
                <QuickPickFilter
                  options={pickOptions}
                  value={activePick}
                  onSelect={selectPick}
                />
              }
              // Chips scroll sideways on a phone without a visible scrollbar (Figma A-02);
              // on desktop they wrap instead, so nothing is cut off at ~1150 px (QA-07)
              className="[scrollbar-width:none] overflow-x-auto px-4 py-3 md:flex-wrap md:overflow-visible md:px-10 [&::-webkit-scrollbar]:hidden"
            />
          </div>

          <div className="flex flex-1 md:mx-auto md:min-h-0 md:w-full md:max-w-7xl md:gap-8 md:px-10">
            <ListPanel
              snap={panelSnap}
              onSnapChange={setPanelSnap}
              scrollResetKey={JSON.stringify(search)}
              onVisibleHeightChange={setPanelPeekHeight}
              isHidden={selectedEvent !== undefined}
              hasSearchRow={hasSearchRow}
            >
              <EventList
                events={events ?? []}
                hasMore={more.hasMore}
                onLoadMore={more.loadMore}
                isLoadingMore={more.isLoadingMore}
                hasLoadMoreFailed={more.hasLoadMoreFailed}
                isLoading={isPending}
                error={error}
                // Only the error state offers a retry; refocusing the tab refetches.
                onRetry={retry}
                // desktop: the selected pin's card stays marked in the list (Figma A-03ad)
                highlightedId={highlightedId ?? selectedEvent?.id}
                onHighlight={setHighlightedId}
                onClearFilters={canClear ? clear : undefined}
                clearFiltersLabel={clearLabel}
                sortControl={
                  <SortMenu
                    value={sort}
                    isDistanceAvailable={Boolean(center)}
                    isPast={isPast}
                    // the order okolí implies stays out of the URL
                    onChange={(razeni) =>
                      setSearch({
                        razeni:
                          razeni === (search.okoli ? "vzdalenost" : "termin") ? undefined : razeni,
                      })
                    }
                  />
                }
                isDistanceShown={isDistanceShown}
                isPast={isPast}
                after={
                  isListShort ? (
                    <NearestBeyond
                      events={nearest.events}
                      shown={listedIds}
                      highlightedId={highlightedId ?? selectedEvent?.id}
                      onHighlight={setHighlightedId}
                    />
                  ) : null
                }
                empty={
                  <EmptyEvents
                    search={search}
                    catalog={catalog}
                    isVisitor={!session.user && !session.isPending}
                    onSearchChange={setSearch}
                    nearest={nearest}
                    inertAfter={listInertAfter}
                    highlightedId={highlightedId ?? selectedEvent?.id}
                    onHighlight={setHighlightedId}
                  />
                }
                inertAfter={listInertAfter}
              />
            </ListPanel>

            <div
              // hidden, not unmounted, under the pulled-up list; inert keeps it out of Tab order
              aria-hidden={!isMapVisible}
              inert={!isMapVisible}
              // mobile: the OSM attribution sits bottom right just above the closed list
              // sheet, or above the preview that took its place, instead of hiding under it
              // (! because leaflet.css isn't layered)
              style={
                isDesktop
                  ? undefined
                  : ({ "--map-bottom-inset": `${mapBottomInset}px` } as CSSProperties)
              }
              className={cn(
                "absolute inset-0 md:static md:min-w-0 md:flex-1 md:py-8",
                !isDesktop && "[&_.leaflet-bottom]:bottom-(--map-bottom-inset)!",
              )}
            >
              <div className="relative size-full overflow-hidden md:rounded-2xl md:border md:border-card-border">
                <EventsMap
                  events={shownEvents}
                  fitKey={fitKey}
                  highlightedId={highlightedId}
                  selectedId={selectedEvent?.id}
                  onSelect={setSelectedId}
                  area={area}
                  onAreaSearch={(searched) => {
                    setSelectedId(undefined)
                    void navigate({
                      search: (prev) => ({ ...prev, oblast: toOblast(searched) }),
                      replace: true,
                    })
                  }}
                  center={
                    search.lokalita === ALL_LOCALITIES_SLUG
                      ? CZECHIA_CENTER
                      : (locality ?? CZECHIA_CENTER)
                  }
                  // the phone's search and chips float over the map's top (#288)
                  topInset={isDesktop ? 0 : overlayHeight}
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
          </div>

          {selectedEvent && !isDesktop ? (
            <EventMapPreview
              event={selectedEvent}
              isDesktop={false}
              onCoverChange={setPreviewCover}
              isPast={isPast}
            />
          ) : null}

          {/* N19: a phone floats „Založit akci“ bottom right, out of the way of an open preview */}
          {session.user && !(selectedEvent && !isDesktop) ? (
            <CreateEventButton placement="floating" />
          ) : null}
          {isListExpanded ? (
            // Figma: Map action „Mapa“ over the pulled-up list
            <Button
              variant="outline"
              onClick={() => setPanelSnap("peek")}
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
