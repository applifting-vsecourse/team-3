import { useMemo } from "react"
import { divIcon } from "leaflet"
import { Marker } from "react-leaflet"

import type { MapPinData } from "./mapGeometry"
import { PIN_BOX, pinHtml } from "./mapPin"

type MapMarkerProps = {
  pin: MapPinData
  isHighlighted: boolean
  isSelected: boolean
  onClick?: (pinId: string) => void
}

export function MapMarker({ pin, isHighlighted, isSelected, onClick }: MapMarkerProps) {
  const icon = useMemo(() => {
    const { width, height } = PIN_BOX
    return divIcon({
      html: pinHtml(pin.variant, isHighlighted || isSelected ? pin.label : undefined, {
        isSelected,
        isPromoted: pin.isPromoted,
      }),
      // Leaflet makes the whole box take taps; only the pin's shape does (mapPin.ts, QA-03)
      className: "pointer-events-none!",
      iconSize: [width, height],
      // the tip of the pin sits on the place
      iconAnchor: [width / 2, height],
    })
  }, [pin.variant, pin.label, pin.isPromoted, isHighlighted, isSelected])

  return (
    <Marker
      position={[pin.lat, pin.lng]}
      icon={icon}
      // The list next to the map is the accessible way to the events, so the
      // pins stay out of the Tab order.
      interactive={Boolean(onClick)}
      eventHandlers={onClick ? { click: () => onClick(pin.id) } : undefined}
      title={onClick ? pin.label : undefined}
      keyboard={false}
      zIndexOffset={
        isSelected
          ? 2000
          : isHighlighted
            ? 1000
            : (pin.variant === "highlighted" ? 100 : 0) + (pin.isPromoted ? 200 : 0)
      }
    />
  )
}
