import { useMemo } from "react"
import { divIcon } from "leaflet"
import { Marker } from "react-leaflet"

import { CLUSTER_SIZE, clusterHtml } from "./mapPin"

type MapClusterProps = {
  lat: number
  lng: number
  count: number
  hasMissing: boolean
  onClick: () => void
}

export function MapCluster({ lat, lng, count, hasMissing, onClick }: MapClusterProps) {
  const icon = useMemo(
    () =>
      divIcon({
        html: clusterHtml(count, hasMissing),
        className: "",
        iconSize: [CLUSTER_SIZE, CLUSTER_SIZE],
        iconAnchor: [CLUSTER_SIZE / 2, CLUSTER_SIZE / 2],
      }),
    [count, hasMissing],
  )
  return (
    <Marker
      position={[lat, lng]}
      icon={icon}
      eventHandlers={{ click: onClick }}
      // like the pins: the list is the way for a keyboard and a screen reader
      keyboard={false}
      title={`${count} ${count >= 2 && count <= 4 ? "akce" : "akcí"} – přiblížit`}
      zIndexOffset={500}
    />
  )
}
