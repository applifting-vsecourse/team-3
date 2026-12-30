import { useEffect } from "react"
import { useMap } from "react-leaflet"

/**
 * Marks Leaflet's container, the map's one focusable element (Leaflet gives it tabindex="0" to
 * move the map from the keyboard), as where useRevealFormErrors puts the focus when the place
 * is missing (#291). The region around it can't take the focus, and inside it are links
 * (attribution) and buttons (zoom) that mustn't get it instead.
 */
export function MarkFocusTarget() {
  const map = useMap()
  useEffect(() => {
    const container = map.getContainer()
    container.dataset.focusTarget = ""
    return () => {
      delete container.dataset.focusTarget
    }
  }, [map])
  return null
}
