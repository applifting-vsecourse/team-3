import { useMemo, useState } from "react"
import { latLngBounds, point, type Map as LeafletMap } from "leaflet"
import { useMap, useMapEvents } from "react-leaflet"

import { REDUCED_MOTION_QUERY } from "@/hooks/useMediaQuery"

import { MapCluster } from "./MapCluster"
import type { MapPinData } from "./mapGeometry"
import { clusterZoom } from "./mapGeometry"
import { MapMarker } from "./MapMarker"
import { PinClusters, spreadSamePlace } from "./pinClusters"

type MapPinsProps = {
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
export function MapPins({
  pins: placed,
  highlightedId,
  selectedId,
  onPinClick,
  isClustered,
}: MapPinsProps) {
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
      <MapMarker
        key={item.pin.id}
        pin={item.pin}
        isHighlighted={item.pin.id === highlightedId}
        isSelected={item.pin.id === selectedId}
        onClick={onPinClick}
      />
    ) : (
      <MapCluster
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
