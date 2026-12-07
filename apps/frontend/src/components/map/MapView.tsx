import { useEffect, useMemo, useState } from "react"
import { divIcon, latLngBounds, point, type Map as LeafletMap } from "leaflet"
import { RotateCw } from "lucide-react"
import {
  AttributionControl,
  MapContainer,
  Marker,
  TileLayer,
  useMap,
  useMapEvents,
  ZoomControl,
} from "react-leaflet"

import "leaflet/dist/leaflet.css"
import "./map.css"

import { Button } from "@/components/ui/button"
import { REDUCED_MOTION_QUERY } from "@/hooks/useMediaQuery"
import { cn } from "@/lib/utils"

import { CLUSTER_SIZE, clusterHtml, PIN_BOX, pinHtml, type PinVariant } from "./mapPin"
import { OSM_ATTRIBUTION } from "./osmAttribution"
import { PinClusters, spreadSamePlace } from "./pinClusters"
import { StopZoomOnUnmount } from "./StopZoomOnUnmount"
import { createUserMoveTracker } from "./userMoveTracker"

export type MapPinData = {
  id: string
  lat: number
  lng: number
  variant: PinVariant
  /** Shown above the pin while it is highlighted or selected. */
  label: string
  /** A topped event (#69): the pin carries the topped mark and stands above the others. */
  isPromoted?: boolean
}

export type MapCenter = { lat: number; lng: number; zoom?: number }

/** A rectangle of the map in degrees: what is in view („Hledat v této oblasti“, #56). */
export type MapArea = { west: number; south: number; east: number; north: number }

type MapViewProps = {
  pins: MapPinData[]
  /**
   * What the view fits to (QA-A280): the page's filters, so more pins of the same search
   * („Načíst další“, a refetch on returning to the tab) leave a map the user moved where it is.
   * Without it, the set of pins.
   */
  fitKey?: string
  /** Pin to raise and label, e.g. the event card under the mouse. */
  highlightedId?: string
  /** The tapped pin (#56): bigger, labelled, never in a cluster; its preview is the page's. */
  selectedId?: string
  /** Where the map looks when there are no pins (e.g. the chosen locality); `zoom` for more than a city. */
  center: MapCenter
  /** Zoom buttons bottom right; on touch screens pinch zoom is enough. */
  hasZoomControl?: boolean
  /** Makes the pins clickable, e.g. to select an event. */
  onPinClick?: (pinId: string) => void
  /** A tap on the map itself, not on a pin, e.g. to close a preview. */
  onMapClick?: () => void
  /** Nearby pins join into clusters with a count (#56); a tap on one zooms in. */
  isClustered?: boolean
  /**
   * The area the list is limited to: the map shows it instead of fitting the
   * pins, so searching an area never moves the map away from it.
   */
  area?: MapArea
  /** After the user moves the map, „Hledat v této oblasti“ offers this with the area in view. */
  onAreaSearch?: (area: MapArea) => void
  /**
   * How much of the map's top edge something floats over (px) — on a phone /akce has its
   * search and chips there (#288). „Hledat v této oblasti“ goes right under it, never under it.
   */
  topInset?: number
  /**
   * A map inside a scrolling page (the event detail, #373): it can be moved and zoomed, but the
   * page keeps scrolling over it — the mouse wheel scrolls the page (zoom by the buttons), and
   * on a touch screen one finger scrolls the page while two move and pinch the map.
   */
  isScrollSafe?: boolean
  label?: string
  className?: string
}

/**
 * What the map fits itself to: the searched area, else the set of pins (or, without pins,
 * the centre). It changes exactly when `FitToArea` or `FitToPins` moves the map — not when a
 * pin is highlighted or selected — so a move the user made counts only for the view it
 * started from.
 */
export function viewKey({
  area,
  pins,
  center,
  fitKey,
}: {
  area?: MapArea
  pins: MapPinData[]
  center: MapCenter
  fitKey?: string
}): string {
  if (area) return `area:${Object.values(area).join(",")}`
  // FitToPins refits on a new centre too, even with the same pins
  return `pins:${fitKey ?? pinsKey(pins)}@${center.lat},${center.lng},${center.zoom ?? ""}`
}

const pinsKey = (pins: { id: string }[]) => pins.map((pin) => pin.id).join(",")

/**
 * A finger, not a mouse: one finger dragging the map would stop the page from scrolling over
 * it, so a scroll-safe map leaves one finger to the page (Leaflet's pinch still moves it).
 * Only the primary pointer counts: a laptop with a touch screen is a mouse device here, so a
 * finger on its screen drags the map — its page scrolls by the trackpad or the wheel, which
 * the map leaves alone (decided in review #416).
 */
export function isCoarsePointer(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(pointer: coarse)").matches
    : false
}

const DEFAULT_ZOOM = 12
// One or two nearby events would otherwise zoom in to single streets and
// lose where in the city they are; 14 still shows the district around them.
const FIT_MAX_ZOOM = 14

/**
 * Leaflet + OpenStreetMap (B-004, Q1), the pins mode: a set of points from
 * the API. No device location (GPS is out of scope, F-08).
 */
export function MapView({
  pins,
  fitKey,
  highlightedId,
  selectedId,
  center,
  hasZoomControl = true,
  onPinClick,
  onMapClick,
  isClustered = false,
  area,
  onAreaSearch,
  topInset = 0,
  isScrollSafe = false,
  label = "Mapa akcí",
  className,
}: MapViewProps) {
  // the move belongs to the view it followed: a new search, or the map fitting itself to
  // another set of pins (another filter), puts the button away (review #276)
  const shownKey = viewKey({ area, pins, center, fitKey })
  const [moved, setMoved] = useState<{ area: MapArea; after: string }>()
  const movedArea = moved?.after === shownKey ? moved.area : undefined

  return (
    // MapContainer doesn't pass aria attributes on, hence the wrapper
    <div
      role="region"
      aria-label={label}
      className={cn("relative isolate z-0 size-full", className)}
    >
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={center.zoom ?? DEFAULT_ZOOM}
        zoomControl={false}
        attributionControl={false}
        dragging={!isScrollSafe || !isCoarsePointer()}
        scrollWheelZoom={!isScrollSafe}
        boxZoom={!isScrollSafe}
        className="size-full bg-muted"
      >
        <AttributionControl
          position="bottomright"
          // no „Leaflet“ link: a shorter strip to hit by mistake (osmAttribution.ts)
          prefix={false}
        />
        {hasZoomControl ? (
          // Czech names: Leaflet's „Zoom in“ / „Zoom out“ would be the title and the label read
          // out (review #416)
          <ZoomControl
            position="bottomright"
            zoomInTitle="Přiblížit"
            zoomOutTitle="Oddálit"
          />
        ) : null}
        <TileLayer
          attribution={OSM_ATTRIBUTION}
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {/* leaving the page mid-zoom must not throw (Leaflet 1.9) */}
        <StopZoomOnUnmount />
        {area ? (
          <FitToArea area={area} />
        ) : (
          <FitToPins
            pins={pins}
            center={center}
            fitKey={fitKey}
          />
        )}
        {onMapClick || onAreaSearch ? (
          <MapEvents
            onMapClick={onMapClick}
            onUserMove={
              onAreaSearch ? (movedTo) => setMoved({ area: movedTo, after: shownKey }) : undefined
            }
          />
        ) : null}
        <Pins
          pins={pins}
          highlightedId={highlightedId}
          selectedId={selectedId}
          onPinClick={onPinClick}
          isClustered={isClustered}
        />
      </MapContainer>
      {onAreaSearch && movedArea ? (
        <AreaSearchButton
          topInset={topInset}
          onClick={() => {
            onAreaSearch(movedArea)
            setMoved(undefined)
          }}
        />
      ) : null}
    </div>
  )
}

/**
 * „Hledat v této oblasti“ (Figma A-02, A-03ad): over the map at the top, after the map was
 * moved — on a phone 12 px under the search and chips floating there (A-02, A-02k, A-03a;
 * #288), never under them.
 */
export function AreaSearchButton({
  topInset = 0,
  onClick,
}: {
  topInset?: number
  onClick: () => void
}) {
  return (
    <Button
      variant="outline"
      onClick={onClick}
      style={topInset > 0 ? { top: topInset } : undefined}
      className="absolute top-0 left-1/2 z-[1000] mt-3 h-10 -translate-x-1/2 bg-background shadow-md"
    >
      <RotateCw />
      Hledat v této oblasti
    </Button>
  )
}

type PinsProps = {
  pins: MapPinData[]
  highlightedId?: string
  selectedId?: string
  onPinClick?: (pinId: string) => void
  isClustered: boolean
}

/**
 * The pins, clustered or not. The highlighted and the selected pin always
 * stand on their own, so their label shows and a hovered card never hides
 * inside a cluster.
 */
function Pins({ pins: placed, highlightedId, selectedId, onPinClick, isClustered }: PinsProps) {
  const map = useMap()
  // events at one place side by side, so none hides under another (QA-03)
  const pins = useMemo(() => spreadSamePlace(placed), [placed])
  const [zoom, setZoom] = useState(() => map.getZoom())
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) })

  const isRaised = (pin: MapPinData) => pin.id === highlightedId || pin.id === selectedId
  const clusters = useMemo(
    () => (isClustered ? new PinClusters(pins.filter((pin) => !isRaised(pin))) : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- isRaised reads these two
    [pins, isClustered, highlightedId, selectedId],
  )
  const items = clusters
    ? [...clusters.at(zoom), ...pins.filter(isRaised).map((pin) => ({ kind: "pin" as const, pin }))]
    : pins.map((pin) => ({ kind: "pin" as const, pin }))

  return items.map((item) =>
    item.kind === "pin" ? (
      <Pin
        key={item.pin.id}
        pin={item.pin}
        isHighlighted={item.pin.id === highlightedId}
        isSelected={item.pin.id === selectedId}
        onClick={onPinClick}
      />
    ) : (
      <Cluster
        key={`cluster-${item.id}`}
        lat={item.lat}
        lng={item.lng}
        count={item.count}
        hasMissing={item.hasMissing}
        onClick={() => zoomToCluster(map, clusters!, item.id)}
      />
    ),
  )
}

/**
 * Where a tapped cluster zooms (#306): to all its events, at least as far as it splits up. Only
 * to where it splits, zoomed far out (all of Czechia) a tap moved the map a step, the clusters
 * barely changed, and it looked as if the tap did nothing (PO 10. 11.).
 */
export function clusterZoom(fitZoom: number, expansionZoom: number): number {
  // a map without a size (not laid out yet) can't fit anything: Leaflet gives NaN
  if (!Number.isFinite(fitZoom)) return expansionZoom
  return Math.max(expansionZoom, Math.min(fitZoom, FIT_MAX_ZOOM))
}

function zoomToCluster(map: LeafletMap, clusters: PinClusters, clusterId: number) {
  const { west, south, east, north } = clusters.bounds(clusterId)
  const bounds = latLngBounds([south, west], [north, east])
  // the same margin as fitting the pins: 48 px on each side
  const fitZoom = map.getBoundsZoom(bounds, false, point(96, 96))
  const center = bounds.getCenter()
  const zoom = clusterZoom(fitZoom, clusters.expansionZoom(clusterId))
  // „Omezit pohyb“: straight there, no flight out and in across zoom levels (QA-A176)
  if (window.matchMedia?.(REDUCED_MOTION_QUERY).matches) {
    map.setView(center, zoom, { animate: false })
  } else {
    map.flyTo(center, zoom)
  }
}

type PinProps = {
  pin: MapPinData
  isHighlighted: boolean
  isSelected: boolean
  onClick?: (pinId: string) => void
}

function Pin({ pin, isHighlighted, isSelected, onClick }: PinProps) {
  const icon = useMemo(() => {
    const { width, height } = PIN_BOX
    return divIcon({
      html: pinHtml(pin.variant, isHighlighted || isSelected ? pin.label : undefined, {
        isSelected,
        isPromoted: pin.isPromoted,
      }),
      // Leaflet makes the whole box take taps; only the pin's shape does (mapPin.ts, QA-03)
      className: "pointer-events-none!",
      iconSize: [width, height],
      // the tip of the pin sits on the place
      iconAnchor: [width / 2, height],
    })
  }, [pin.variant, pin.label, pin.isPromoted, isHighlighted, isSelected])

  return (
    <Marker
      position={[pin.lat, pin.lng]}
      icon={icon}
      // The list next to the map is the accessible way to the events, so the
      // pins stay out of the Tab order.
      interactive={Boolean(onClick)}
      eventHandlers={onClick ? { click: () => onClick(pin.id) } : undefined}
      title={onClick ? pin.label : undefined}
      keyboard={false}
      zIndexOffset={
        isSelected
          ? 2000
          : isHighlighted
            ? 1000
            : (pin.variant === "highlighted" ? 100 : 0) + (pin.isPromoted ? 200 : 0)
      }
    />
  )
}

type ClusterProps = {
  lat: number
  lng: number
  count: number
  hasMissing: boolean
  onClick: () => void
}

function Cluster({ lat, lng, count, hasMissing, onClick }: ClusterProps) {
  const icon = useMemo(
    () =>
      divIcon({
        html: clusterHtml(count, hasMissing),
        className: "",
        iconSize: [CLUSTER_SIZE, CLUSTER_SIZE],
        iconAnchor: [CLUSTER_SIZE / 2, CLUSTER_SIZE / 2],
      }),
    [count, hasMissing],
  )
  return (
    <Marker
      position={[lat, lng]}
      icon={icon}
      eventHandlers={{ click: onClick }}
      // like the pins: the list is the way for a keyboard and a screen reader
      keyboard={false}
      title={`${count} ${count >= 2 && count <= 4 ? "akce" : "akcí"} – přiblížit`}
      zIndexOffset={500}
    />
  )
}

/**
 * The view as an area the API takes. Zoomed far out, or panned past the date line, Leaflet
 * reports longitudes beyond ±180° (latitudes too), which the URL schema would drop and
 * „Hledat v této oblasti“ would do nothing; the area is cut to the Earth (review #276).
 */
export const toArea = ({ west, south, east, north }: MapArea): MapArea => {
  const clamp = (degrees: number, limit: number) => Math.min(limit, Math.max(-limit, degrees))
  // four decimals are ~10 m: enough for a map view, short in the URL
  const round = (degrees: number) => Math.round(degrees * 10_000) / 10_000
  return {
    west: round(clamp(west, 180)),
    south: round(clamp(south, 90)),
    east: round(clamp(east, 180)),
    north: round(clamp(north, 90)),
  }
}

const areaOf = (map: LeafletMap): MapArea => {
  const bounds = map.getBounds()
  return toArea({
    west: bounds.getWest(),
    south: bounds.getSouth(),
    east: bounds.getEast(),
    north: bounds.getNorth(),
  })
}

/**
 * A tap on the map itself, and moves the user made. Fitting the view to the
 * pins or to an area moves the map too; only a move that starts during or
 * right after the user's own pointer, wheel or key counts (`createUserMoveTracker`),
 * so the button never appears by itself — not even after a tap on a pin.
 */
function MapEvents({
  onMapClick,
  onUserMove,
}: {
  onMapClick?: () => void
  onUserMove?: (area: MapArea) => void
}) {
  const [tracker] = useState(createUserMoveTracker)
  const map = useMapEvents({
    click: () => onMapClick?.(),
    movestart: () => tracker.moveStart(),
    moveend: () => {
      if (tracker.moveEnd()) onUserMove?.(areaOf(map))
    },
  })

  useEffect(() => {
    const container = map.getContainer()
    const listeners = [
      ["pointerdown", tracker.pointerDown],
      ["pointerup", tracker.pointerUp],
      ["pointercancel", tracker.pointerUp],
      ["wheel", tracker.input],
      ["keydown", tracker.input],
    ] as const
    // capture: a pin or a cluster must not hide the pointer from the map
    const options = { passive: true, capture: true }
    for (const [event, listener] of listeners) container.addEventListener(event, listener, options)
    return () => {
      for (const [event, listener] of listeners) {
        container.removeEventListener(event, listener, options)
      }
    }
  }, [map, tracker])

  return null
}

/** Shows the searched area as it was when the user asked for it. */
function FitToArea({ area }: { area: MapArea }) {
  const map = useMap()
  const key = Object.values(area).join(",")

  useEffect(() => {
    map.fitBounds([
      [area.south, area.west],
      [area.north, area.east],
    ])
    // `key` stands for `area`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map])

  return null
}

/**
 * Fits the view to the pins when the set of pins changes (another filter),
 * not on every render — so opening the list panel keeps the map where it is.
 */
function FitToPins({
  pins,
  center,
  fitKey,
}: {
  pins: MapPinData[]
  center: MapCenter
  fitKey?: string
}) {
  const map = useMap()
  const key = fitKey ?? pinsKey(pins)

  useEffect(() => {
    if (pins.length === 0) {
      map.setView([center.lat, center.lng], center.zoom ?? DEFAULT_ZOOM)
      return
    }
    const bounds = latLngBounds(pins.map((pin) => [pin.lat, pin.lng]))
    map.fitBounds(bounds, { padding: [48, 48], maxZoom: FIT_MAX_ZOOM })
    // `key` stands for `pins`: refit only when the set of events changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map, center.lat, center.lng, center.zoom])

  return null
}
