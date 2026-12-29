import { useEffect, useEffectEvent, type RefObject } from "react"
import { useMap } from "react-leaflet"

import type { LatLng } from "./mapGeometry"

/** Close enough to check the spot of a found address. */
const PLACE_ZOOM = 16

const isSamePoint = (a: LatLng | null, b: LatLng | null) =>
  a !== null && b !== null && a.lat === b.lat && a.lng === b.lng

/**
 * A place set from outside the map, e.g. a picked address, is brought into
 * view; one picked on the map stays where the user put it, the map doesn't move.
 */
export function ShowPlace({
  value,
  shownRef,
}: {
  value: LatLng | null
  shownRef: RefObject<LatLng | null>
}) {
  const map = useMap()
  const show = useEffectEvent(() => {
    if (!value || isSamePoint(value, shownRef.current)) return
    shownRef.current = value
    map.setView([value.lat, value.lng], Math.max(map.getZoom(), PLACE_ZOOM))
  })
  // only a new place moves the map, not the same one in a new object
  useEffect(() => show(), [value?.lat, value?.lng, map])
  return null
}
