import { useEffect } from "react"
import { useMap } from "react-leaflet"

import type { MapArea } from "./mapGeometry"

/** Shows the searched area as it was when the user asked for it. */
export function FitToArea({ area }: { area: MapArea }) {
  const map = useMap()
  // the numbers, not the object: an equal area in a new object must not move the map
  const { south, west, north, east } = area

  useEffect(() => {
    map.fitBounds([
      [south, west],
      [north, east],
    ])
  }, [south, west, north, east, map])

  return null
}
