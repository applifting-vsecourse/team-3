import { useEffect, useEffectEvent } from "react"
import { useMap } from "react-leaflet"

import { PICKER_ZOOM, type LatLng } from "./mapGeometry"

/** Moves to a newly chosen locality, but never away from a picked place. */
export function FollowCenter({ center, hasPoint }: { center: LatLng; hasPoint: boolean }) {
  const map = useMap()
  const follow = useEffectEvent((lat: number, lng: number) => {
    if (!hasPoint) map.setView([lat, lng], PICKER_ZOOM)
  })
  // only a new locality moves the map; picking a place, or removing it, doesn't
  useEffect(() => follow(center.lat, center.lng), [center.lat, center.lng, map])
  return null
}
