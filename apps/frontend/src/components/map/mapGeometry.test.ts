import { describe, expect, it } from "vitest"

import { clusterZoom, toArea, viewKey } from "./mapGeometry"

const praha = { lat: 50.0755, lng: 14.4378 }

describe("clusterZoom (#306)", () => {
  it("fits the cluster's events, at least where it splits up, at most the district", () => {
    expect(clusterZoom(12, 9)).toBe(12)
    expect(clusterZoom(8, 9)).toBe(9)
    expect(clusterZoom(18, 9)).toBe(14)
    // events in one place split up only at street level
    expect(clusterZoom(18, 17)).toBe(17)
  })

  it("without a laid-out map zooms to where the cluster splits up", () => {
    // Leaflet's getBoundsZoom gives NaN for a map without a size
    expect(clusterZoom(Number.NaN, 9)).toBe(9)
  })
})

describe("viewKey: what a user's move belongs to (review #276)", () => {
  const pin = (id: string) => ({ id, lat: 50, lng: 14, variant: "default" as const, label: id })
  const view = { pins: [pin("a"), pin("b")], center: praha }

  it("changes when the map fits itself to another set of pins, e.g. another locality", () => {
    expect(viewKey({ ...view, pins: [pin("c")] })).not.toBe(viewKey(view))
    expect(viewKey({ ...view, pins: [] })).not.toBe(viewKey(view))
  })

  it("changes with the centre the map falls back to", () => {
    expect(viewKey({ ...view, center: { lat: 49.2, lng: 16.6 } })).not.toBe(viewKey(view))
  })

  it("stays for the same pins, whatever is highlighted, so the button stays too", () => {
    expect(viewKey({ ...view, pins: [pin("a"), { ...pin("b"), variant: "highlighted" }] })).toBe(
      viewKey(view),
    )
  })

  it("with a fitKey (the filters) more pins of the same search keep it, so the button stays (QA-A280)", () => {
    const fitKey = "lokalita=praha-8"
    expect(viewKey({ ...view, pins: [pin("a"), pin("b"), pin("c")], fitKey })).toBe(
      viewKey({ ...view, fitKey }),
    )
    expect(viewKey({ ...view, fitKey: "lokalita=brno" })).not.toBe(viewKey({ ...view, fitKey }))
  })

  it("in a searched area is the area, not the pins it found", () => {
    const area = { west: 14.3, south: 50, east: 14.6, north: 50.15 }
    expect(viewKey({ ...view, area })).toBe(viewKey({ ...view, pins: [pin("c")], area }))
    expect(viewKey({ ...view, area })).not.toBe(viewKey(view))
  })
})

describe("toArea (review #276)", () => {
  it("cuts a view zoomed out past the Earth's edges to the Earth", () => {
    expect(toArea({ west: -250.123456, south: -95, east: 310, north: 91 })).toEqual({
      west: -180,
      south: -90,
      east: 180,
      north: 90,
    })
  })

  it("keeps an ordinary view, rounded to four decimals", () => {
    expect(toArea({ west: 14.123456, south: 50.000049, east: 14.6, north: 50.2 })).toEqual({
      west: 14.1235,
      south: 50,
      east: 14.6,
      north: 50.2,
    })
  })
})
