import { useMapEvents } from "react-leaflet"

import type { LatLng } from "./mapGeometry"

export function PickOnClick({ onPick }: { onPick: (point: LatLng) => void }) {
  useMapEvents({
    click: (event) => onPick({ lat: event.latlng.lat, lng: event.latlng.lng }),
  })
  return null
}
