import { type Map as LeafletMap } from "leaflet"

import { type PinVariant } from "./mapPin"

export type MapPinData = {
  id: string
  lat: number
  lng: number
  variant: PinVariant
  /** Shown above the pin while it is highlighted or selected. */
  label: string
  /** A topped event (#69): the pin carries the topped mark and stands above the others. */
  isPromoted?: boolean
}

export type LatLng = { lat: number; lng: number }

export type MapCenter = { lat: number; lng: number; zoom?: number }

/** A rectangle of the map in degrees: what is in view („Hledat v této oblasti“, #56). */
export type MapArea = { west: number; south: number; east: number; north: number }

/**
 * What the map fits itself to: the searched area, else the set of pins (or, without pins,
 * the centre). It changes exactly when `FitToArea` or `FitToPins` moves the map — not when a
 * pin is highlighted or selected — so a move the user made counts only for the view it
 * started from.
 */
export function viewKey({
  area,
  pins,
  center,
  fitKey,
}: {
  area?: MapArea
  pins: MapPinData[]
  center: MapCenter
  fitKey?: string
}): string {
  if (area) return `area:${Object.values(area).join(",")}`
  // FitToPins refits on a new centre too, even with the same pins
  return `pins:${fitKey ?? pinsKey(pins)}@${center.lat},${center.lng},${center.zoom ?? ""}`
}

export const pinsKey = (pins: { id: string }[]) => pins.map((pin) => pin.id).join(",")

/**
 * A finger, not a mouse: one finger dragging the map would stop the page from scrolling over
 * it, so a scroll-safe map leaves one finger to the page (Leaflet's pinch still moves it).
 * Only the primary pointer counts: a laptop with a touch screen is a mouse device here, so a
 * finger on its screen drags the map — its page scrolls by the trackpad or the wheel, which
 * the map leaves alone (decided in review #416).
 */
export function isCoarsePointer(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(pointer: coarse)").matches
    : false
}

/** Picking a place starts closer than looking at events. */
export const PICKER_ZOOM = 14
export const DEFAULT_ZOOM = 12

// One or two nearby events would otherwise zoom in to single streets and
// lose where in the city they are; 14 still shows the district around them.
export const FIT_MAX_ZOOM = 14

/**
 * Where a tapped cluster zooms (#306): to all its events, at least as far as it splits up. Only
 * to where it splits, zoomed far out (all of Czechia) a tap moved the map a step, the clusters
 * barely changed, and it looked as if the tap did nothing (PO 10. 11.).
 */
export function clusterZoom(fitZoom: number, expansionZoom: number): number {
  // a map without a size (not laid out yet) can't fit anything: Leaflet gives NaN
  if (!Number.isFinite(fitZoom)) return expansionZoom
  return Math.max(expansionZoom, Math.min(fitZoom, FIT_MAX_ZOOM))
}

/**
 * The view as an area the API takes. Zoomed far out, or panned past the date line, Leaflet
 * reports longitudes beyond ±180° (latitudes too), which the URL schema would drop and
 * „Hledat v této oblasti“ would do nothing; the area is cut to the Earth (review #276).
 */
export const toArea = ({ west, south, east, north }: MapArea): MapArea => {
  const clamp = (degrees: number, limit: number) => Math.min(limit, Math.max(-limit, degrees))
  // four decimals are ~10 m: enough for a map view, short in the URL
  const round = (degrees: number) => Math.round(degrees * 10_000) / 10_000
  return {
    west: round(clamp(west, 180)),
    south: round(clamp(south, 90)),
    east: round(clamp(east, 180)),
    north: round(clamp(north, 90)),
  }
}

export const areaOf = (map: LeafletMap): MapArea => {
  const bounds = map.getBounds()
  return toArea({
    west: bounds.getWest(),
    south: bounds.getSouth(),
    east: bounds.getEast(),
    north: bounds.getNorth(),
  })
}
