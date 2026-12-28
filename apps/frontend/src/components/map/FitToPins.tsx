import { useEffect } from "react"
import { latLngBounds } from "leaflet"
import { useMap } from "react-leaflet"

import type { MapCenter, MapPinData } from "./mapGeometry"
import { DEFAULT_ZOOM, FIT_MAX_ZOOM, pinsKey } from "./mapGeometry"

/**
 * Fits the view to the pins when the set of pins changes (another filter),
 * not on every render — so opening the list panel keeps the map where it is.
 */
export function FitToPins({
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for `pins`: refit only when the set of events changes
  }, [key, map, center.lat, center.lng, center.zoom])

  return null
}
