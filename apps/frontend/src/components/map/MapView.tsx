import { useState } from "react"
import { AttributionControl, MapContainer, TileLayer, ZoomControl } from "react-leaflet"

import "leaflet/dist/leaflet.css"
import "./map.css"

import { cn } from "@/lib/utils"

import { AreaSearchButton } from "./AreaSearchButton"
import { FitToArea } from "./FitToArea"
import { FitToPins } from "./FitToPins"
import { MapEvents } from "./MapEvents"
import type { MapArea, MapCenter, MapPinData } from "./mapGeometry"
import { DEFAULT_ZOOM, isCoarsePointer, viewKey } from "./mapGeometry"
import { MapPins } from "./MapPins"
import { OSM_ATTRIBUTION } from "./osmAttribution"
import { StopZoomOnUnmount } from "./StopZoomOnUnmount"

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
        <MapPins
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
