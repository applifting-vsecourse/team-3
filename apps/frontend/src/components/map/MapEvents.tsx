import { useEffect, useState } from "react"
import { useMapEvents } from "react-leaflet"

import type { MapArea } from "./mapGeometry"
import { areaOf } from "./mapGeometry"
import { createUserMoveTracker } from "./userMoveTracker"

/**
 * A tap on the map itself, and moves the user made. Fitting the view to the
 * pins or to an area moves the map too; only a move that starts during or
 * right after the user's own pointer, wheel or key counts (`createUserMoveTracker`),
 * so the button never appears by itself — not even after a tap on a pin.
 */
export function MapEvents({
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
