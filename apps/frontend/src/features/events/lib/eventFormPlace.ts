import type { Catalog } from "@/lib/catalog/catalogSearch"
import { PRAHA_SLUG } from "@/lib/catalog/localityOptions"

import { distanceKm } from "@/features/events/api/addressSearch"

type Point = { lat: number; lng: number }
type Locality = Catalog["localities"][number]

/** Where the map starts: the picked locality, a guess from the page, or the biggest city. */
export const mapCenterOf = (
  localities: Locality[],
  selected: Locality | undefined,
  initialMapCenter: Point | undefined,
): Point =>
  selected ??
  initialMapCenter ??
  // the biggest city, as the locality picker lists it first
  localities.find((l) => l.slug === PRAHA_SLUG) ??
  localities[0] ?? { lat: 50.0755, lng: 14.4378 }

/**
 * The locality to offer moving the pin to, after the organizer picked a locality by hand and
 * the pin stayed more than 2 km off. The catalog has only locality centers, so this is a hint.
 */
export const suggestedCenterOf = (
  didChangeLocality: boolean,
  place: Point | null,
  selected: Locality | undefined,
): Locality | null =>
  didChangeLocality && place && selected && distanceKm(place, selected) > 2 ? selected : null
