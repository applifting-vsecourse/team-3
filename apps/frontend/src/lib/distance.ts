/** A point on the map, as the catalog's localities and the events carry it. */
export type GeoPoint = { lat: number; lng: number }

/** Kilometres between two points; equirectangular, plenty at the scale of Czechia. */
export const distanceKm = (a: GeoPoint, b: GeoPoint): number => {
  const toRad = Math.PI / 180
  const x = (b.lng - a.lng) * toRad * Math.cos(((a.lat + b.lat) / 2) * toRad)
  const y = (b.lat - a.lat) * toRad
  return Math.hypot(x, y) * 6371
}
