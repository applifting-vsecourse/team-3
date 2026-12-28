import { useEffect } from "react"
import { useMap } from "react-leaflet"

import type { MapArea } from "./mapGeometry"

/** Shows the searched area as it was when the user asked for it. */
export function FitToArea({ area }: { area: MapArea }) {
  const map = useMap()
  const key = Object.values(area).join(",")

  useEffect(() => {
    map.fitBounds([
      [area.south, area.west],
      [area.north, area.east],
    ])
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for `area`
  }, [key, map])

  return null
}
