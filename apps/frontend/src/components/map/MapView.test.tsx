import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { Map as LeafletMap } from "leaflet"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import type { MapPinData } from "./mapGeometry"
import { MapView } from "./MapView"

const praha = { lat: 50.0755, lng: 14.4378 }

describe("MapView", () => {
  it("renders the OpenStreetMap map with one marker per pin", () => {
    const { container } = render(
      <MapView
        center={praha}
        pins={[
          { id: "a", lat: 50.09, lng: 14.45, variant: "default", label: "Deskovky" },
          { id: "b", lat: 50.1, lng: 14.43, variant: "highlighted", label: "Běh · chybí 1" },
        ]}
      />,
    )

    expect(screen.getByLabelText("Mapa akcí")).toBeInTheDocument()
    expect(container.querySelectorAll(".leaflet-marker-icon")).toHaveLength(2)
    expect(screen.getByText("OpenStreetMap")).toBeInTheDocument()
  })

  it("credits OpenStreetMap in a new tab, without the Leaflet link (PO, 1. 12.)", () => {
    render(
      <MapView
        center={praha}
        pins={[]}
      />,
    )

    const credit = screen.getByRole("link", { name: "OpenStreetMap" })
    expect(credit).toHaveAttribute("href", "https://www.openstreetmap.org/copyright")
    expect(credit).toHaveAttribute("target", "_blank")
    expect(credit).toHaveAttribute("rel", expect.stringContaining("noopener"))
    expect(screen.queryByRole("link", { name: /Leaflet/ })).not.toBeInTheDocument()
  })

  it("labels only the highlighted pin", () => {
    render(
      <MapView
        center={praha}
        highlightedId="b"
        pins={[
          { id: "a", lat: 50.09, lng: 14.45, variant: "default", label: "Deskovky" },
          { id: "b", lat: 50.1, lng: 14.43, variant: "highlighted", label: "Běh · chybí 1" },
        ]}
      />,
    )

    expect(screen.getByText("Běh · chybí 1")).toBeInTheDocument()
    expect(screen.queryByText("Deskovky")).not.toBeInTheDocument()
  })
})

describe("MapView with clusters (#56)", () => {
  const nearby = [
    { id: "a", lat: 50.1, lng: 14.44, variant: "default" as const, label: "Deskovky" },
    { id: "b", lat: 50.101, lng: 14.441, variant: "highlighted" as const, label: "Běh · chybí 1" },
    { id: "c", lat: 50.102, lng: 14.439, variant: "default" as const, label: "Volejbal" },
  ]

  it("joins nearby pins into one cluster with the count, zoomed out", () => {
    const { container } = render(
      <MapView
        center={{ ...praha, zoom: 8 }}
        pins={nearby}
        isClustered
        // keep the given zoom: no fitting to the pins
        area={{ west: 12, south: 48.5, east: 19, north: 51 }}
      />,
    )

    expect(container.querySelectorAll(".leaflet-marker-icon")).toHaveLength(1)
    expect(screen.getByTitle("3 akce – přiblížit")).toHaveTextContent("3")
  })

  it("keeps the selected pin out of the cluster, bigger and labelled", () => {
    const { container } = render(
      <MapView
        center={{ ...praha, zoom: 8 }}
        pins={nearby}
        isClustered
        selectedId="b"
        area={{ west: 12, south: 48.5, east: 19, north: 51 }}
      />,
    )

    expect(container.querySelectorAll(".leaflet-marker-icon")).toHaveLength(2)
    expect(screen.getByText("Běh · chybí 1")).toBeInTheDocument()
    expect(screen.getByTitle("2 akce – přiblížit")).toBeInTheDocument()
  })
})

// #306 (PO 10. 11.): zoomed far out a tap on the map's points seemed to do nothing. The map opens
// on the locality, a pin answers at every zoom and a cluster zooms to all its events.
describe("MapView zoomed out (#306)", () => {
  // Leaflet can't remove an init hook, so one hook for the file, and its list emptied per test
  const maps: LeafletMap[] = []
  beforeAll(() => {
    LeafletMap.addInitHook(function (this: LeafletMap) {
      maps.push(this)
    })
  })
  beforeEach(() => {
    maps.length = 0
    // jsdom has no layout: an 800 × 600 map, so fitting and zooming work as in a browser
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800)
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600)
  })
  afterEach(() => vi.restoreAllMocks())

  const lastMap = () => {
    const map = maps.at(-1)
    if (!map) throw new Error("no map")
    return map
  }
  const czechia = { lat: 49.8, lng: 15.5, zoom: 7 }
  const pin = (id: string, lat: number, lng: number): MapPinData => ({
    id,
    lat,
    lng,
    variant: "default",
    label: id,
  })
  // five events across Praha, a few kilometres apart, and one in Brno
  const praguePins = [
    pin("letna", 50.1, 14.42),
    pin("karlin", 50.093, 14.45),
    pin("smichov", 50.07, 14.4),
    pin("vrsovice", 50.068, 14.46),
    pin("dejvice", 50.105, 14.39),
  ]
  const brno = pin("brno", 49.195, 16.607)

  it("opens on the locality at city zoom while it has no pins", () => {
    render(
      <MapView
        center={praha}
        pins={[]}
      />,
    )

    expect(lastMap().getZoom()).toBe(12)
    expect(lastMap().getCenter()).toMatchObject({ lat: praha.lat, lng: praha.lng })
  })

  it("opens on the locality's pins, never zoomed out past them", () => {
    render(
      <MapView
        center={praha}
        pins={praguePins}
      />,
    )

    const map = lastMap()
    expect(map.getZoom()).toBeGreaterThanOrEqual(11)
    expect(map.getZoom()).toBeLessThanOrEqual(14)
    for (const { lat, lng } of praguePins) expect(map.getBounds().contains([lat, lng])).toBe(true)
  })

  it("all of Czechia opens on the whole country", () => {
    render(
      <MapView
        center={czechia}
        pins={[]}
      />,
    )

    expect(lastMap().getZoom()).toBe(7)
  })

  it("a pin answers a tap zoomed out too", () => {
    const onPinClick = vi.fn()
    const { container } = render(
      <MapView
        center={czechia}
        pins={[brno]}
        isClustered
        onPinClick={onPinClick}
        area={{ west: 12, south: 48.5, east: 19, north: 51 }}
      />,
    )

    fireEvent.click(container.querySelector(".leaflet-marker-icon")!)
    expect(onPinClick).toHaveBeenCalledWith("brno")
  })

  it("a tap on a cluster zooms to all its events, not just a step", async () => {
    // Praha and a town beside it: one cluster for the whole country, which a step closer only
    // loses the town (the seed's Praha: 61 events, splitting at 8, all of them in view at 10)
    const region = [...praguePins, pin("hostivice", 50.081, 14.258)]
    render(
      <MapView
        center={czechia}
        pins={[...region, brno]}
        isClustered
        // keep the country in view: no fitting to the pins
        area={{ west: 12, south: 48.5, east: 19, north: 51 }}
      />,
    )
    const map = lastMap()
    const before = map.getZoom()

    fireEvent.click(screen.getByTitle("6 akcí – přiblížit"))

    // where jsdom has WebKitCSSMatrix (31.1), Leaflet flies there instead of jumping
    await waitFor(() => {
      expect(map.getZoom()).toBeGreaterThanOrEqual(before + 2)
      for (const { lat, lng } of region) expect(map.getBounds().contains([lat, lng])).toBe(true)
    })
  })

  it("with „Omezit pohyb“ it goes straight there, no flight (QA-A176)", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("reduce"),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    const region = [...praguePins, pin("hostivice", 50.081, 14.258)]
    render(
      <MapView
        center={czechia}
        pins={[...region, brno]}
        isClustered
        area={{ west: 12, south: 48.5, east: 19, north: 51 }}
      />,
    )
    const map = lastMap()
    const flyTo = vi.spyOn(map, "flyTo")
    const before = map.getZoom()

    fireEvent.click(screen.getByTitle("6 akcí – přiblížit"))

    expect(flyTo).not.toHaveBeenCalled()
    expect(map.getZoom()).toBeGreaterThanOrEqual(before + 2)
    vi.unstubAllGlobals()
  })
})

// #373: the detail's map can be explored, the page still scrolls over it
describe("MapView isScrollSafe", () => {
  const pin = [{ id: "a", lat: 50.09, lng: 14.45, variant: "default" as const, label: "Deskovky" }]
  // the Leaflet maps made here, to ask their handlers
  const made: LeafletMap[] = []
  beforeAll(() => {
    LeafletMap.addInitHook(function (this: LeafletMap) {
      made.push(this)
    })
  })
  beforeEach(() => {
    made.length = 0
  })
  const pointer = (isCoarse: boolean) =>
    vi.stubGlobal(
      "matchMedia",
      (query: string) =>
        ({ matches: isCoarse && query === "(pointer: coarse)", media: query }) as MediaQueryList,
    )

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("is dragged by a mouse and zoomed by its buttons", () => {
    pointer(false)
    const { container } = render(
      <MapView
        center={praha}
        pins={pin}
        isScrollSafe
      />,
    )

    expect(container.querySelector(".leaflet-container")).toHaveClass("leaflet-grab")
    // the wheel scrolls the page; zoom is the buttons', named in Czech
    const map = made.at(-1)!
    expect(map.scrollWheelZoom.enabled()).toBe(false)
    expect(map.dragging.enabled()).toBe(true)
    // arrows move the map and +/− zoom it once it has focus (review #416)
    expect(map.keyboard.enabled()).toBe(true)
    expect(container.querySelector(".leaflet-control-zoom-in")).toHaveAttribute(
      "aria-label",
      "Přiblížit",
    )
    expect(container.querySelector(".leaflet-control-zoom-out")).toHaveAttribute(
      "aria-label",
      "Oddálit",
    )
  })

  it("leaves one finger to the page on a touch screen", () => {
    pointer(true)
    const { container } = render(
      <MapView
        center={praha}
        pins={pin}
        isScrollSafe
      />,
    )

    expect(container.querySelector(".leaflet-container")).not.toHaveClass("leaflet-grab")
    // one finger scrolls the page, two move and pinch the map
    const map = made.at(-1)!
    expect(map.dragging.enabled()).toBe(false)
    expect(map.touchZoom.enabled()).toBe(true)
    expect(map.keyboard.enabled()).toBe(true)
    expect(map.scrollWheelZoom.enabled()).toBe(false)
    expect(container.querySelector(".leaflet-control-zoom-in")).toBeInTheDocument()
  })
})
