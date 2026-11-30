import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { anOccupancy } from "@/test/anOccupancy"

import {
  mapTiles,
  mapTileUrl,
  renderShareImage,
  withAlpha,
  type MapSnippet,
} from "@/features/events/lib/drawShareCard"
import { shareCardText, type ShareableEvent } from "@/features/events/lib/shareCard"

const event: ShareableEvent = {
  id: "e1",
  title: "Volejbal na Pankráci",
  startsAt: new Date("2026-12-06T17:00:00Z"),
  endsAt: null,
  address: "Hala Pankrác, Praha 4",
  lat: 50.05,
  lng: 14.43,
  activity: { slug: "volejbal", name: "Volejbal", category: { icon: "ball" } },
  locality: { name: "Praha 4" },
  visibility: "public",
  ...anOccupancy(3, 4, 8),
}
const link = "https://hobbyhub.cz/akce/e1"

type Call = { name: string; args: unknown[] }

/**
 * jsdom has no canvas: a 2D context that records what is drawn. Text is 20 px a character wide,
 * so wrapping works as on a real canvas.
 */
function stubCanvas({ taintedTimes = 0 } = {}) {
  const calls: Call[] = []
  let toBlobCount = 0
  const state: Record<string, unknown> = { font: "10px sans-serif", fillStyle: "", filter: "" }
  const context = new Proxy(state, {
    get(target, prop: string) {
      if (prop in target) return target[prop]
      if (prop === "measureText") return (text: string) => ({ width: text.length * 20 })
      if (prop === "createLinearGradient") return () => ({ addColorStop: () => undefined })
      return (...args: unknown[]) => calls.push({ name: prop, args })
    },
    set(target, prop: string, value) {
      target[prop] = value
      return true
    },
  })
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    context as unknown as CanvasRenderingContext2D,
  )
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (callback) {
    toBlobCount += 1
    if (toBlobCount <= taintedTimes) throw new DOMException("Tainted canvas", "SecurityError")
    callback(new Blob(["png"], { type: "image/png" }))
  })
  const texts = () => calls.filter((call) => call.name === "fillText").map((call) => call.args[0])
  const drawn = () => calls.filter((call) => call.name === "drawImage").map((call) => call.args[0])
  return { calls, texts, drawn, clear: () => calls.splice(0) }
}

function anImage(name: string): HTMLImageElement {
  const image = new Image()
  image.alt = name
  Object.defineProperty(image, "naturalWidth", { value: 1600 })
  Object.defineProperty(image, "naturalHeight", { value: 900 })
  return image
}

describe("renderShareImage", () => {
  beforeEach(() => {
    document.documentElement.style.setProperty("--hero", "#0f3626")
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("draws the sticker on transparent: no background, the text stacked", async () => {
    const canvas = stubCanvas()
    const icon = anImage("icon")

    const blob = await renderShareImage("sticker", shareCardText(event, link), { icon })

    expect(blob?.type).toBe("image/png")
    expect(canvas.calls.some((call) => call.name === "fillRect")).toBe(false)
    expect(canvas.drawn()).toEqual([icon])
    expect(canvas.texts()).toEqual(
      expect.arrayContaining([
        "Volejbal",
        "Volejbal na Pankráci",
        "Kdy",
        "Ne 6. 12. · 18:00",
        "Kde",
        "Hala Pankrác · Praha 4",
        "Parta",
        "3 z 8 · chybí 1",
        "HobbyHub",
      ]),
    )
  })

  it("draws the story on the photo, with the date tile and the link", async () => {
    const canvas = stubCanvas()
    const photo = anImage("photo")

    await renderShareImage("story", shareCardText(event, link), { photo })

    expect(canvas.drawn()).toContain(photo)
    expect(canvas.texts()).toEqual(
      expect.arrayContaining([
        "Ne",
        "6. 12.",
        "18:00",
        "Volejbal na Pankráci",
        "hobbyhub.cz/akce/e1",
      ]),
    )
  })

  it("draws the card on the map with its credit, else on the photo", async () => {
    const canvas = stubCanvas()
    const photo = anImage("photo")
    const tile = anImage("tile")
    const map: MapSnippet = { width: 540, height: 405, tiles: [{ image: tile, dx: 0, dy: 0 }] }

    await renderShareImage("card", shareCardText(event, link), { photo, map })

    expect(canvas.drawn()).toEqual([tile])
    expect(canvas.texts()).toContain("© OpenStreetMap")

    canvas.clear()
    await renderShareImage("card", shareCardText(event, link), { photo })
    expect(canvas.drawn()).toEqual([photo])
  })

  it("draws again without the photo when it taints the canvas", async () => {
    const canvas = stubCanvas({ taintedTimes: 1 })
    const photo = anImage("photo")

    const blob = await renderShareImage("story", shareCardText(event, link), { photo })

    expect(blob).not.toBeNull()
    // the first attempt with the photo, the second without
    expect(canvas.drawn()).toEqual([photo])
  })

  it("draws nothing of a members-only event the link doesn't show", async () => {
    const canvas = stubCanvas()
    const text = shareCardText(
      { ...event, title: "Tajný trénink", visibility: "members", group: { name: "Pankráčáci" } },
      link,
    )

    for (const kind of ["sticker", "story", "card"] as const) await renderShareImage(kind, text)

    const texts = canvas.texts().join(" ")
    expect(texts).toContain("Akce jen pro členy skupiny")
    expect(texts).toContain("Pankráčáci")
    expect(texts).not.toContain("Tajný trénink")
    expect(texts).not.toContain("Hala Pankrác")
    expect(texts).not.toContain("3 z 8")
  })

  it("returns null where the browser has no canvas", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null)

    expect(await renderShareImage("sticker", shareCardText(event, link))).toBeNull()
  })
})

describe("mapTiles", () => {
  it("covers the view centred on the place with the tiles around it", () => {
    const tiles = mapTiles(50.05, 14.43, 15, 540, 405)

    // 540 × 405 px needs three columns and two or three rows of 256 px tiles
    const columns = new Set(tiles.map((tile) => tile.x))
    const rows = new Set(tiles.map((tile) => tile.y))
    expect(columns.size).toBe(3)
    expect(rows.size).toBeGreaterThanOrEqual(2)
    expect(rows.size).toBeLessThanOrEqual(3)
    // Prague at zoom 15
    expect([...columns]).toContain(17697)
    // together they cover the whole view
    for (const tile of tiles) {
      expect(tile.dx).toBeGreaterThan(-256)
      expect(tile.dx).toBeLessThan(540)
      expect(tile.dy).toBeGreaterThan(-256)
      expect(tile.dy).toBeLessThan(405)
    }
    expect(Math.min(...tiles.map((tile) => tile.dx))).toBeLessThanOrEqual(0)
    expect(Math.max(...tiles.map((tile) => tile.dx + 256))).toBeGreaterThanOrEqual(540)
  })

  it("uses the detail map's tile server", () => {
    expect(mapTileUrl({ x: 1, y: 2, z: 15, dx: 0, dy: 0 })).toBe(
      "https://tile.openstreetmap.org/15/1/2.png",
    )
  })
})

describe("withAlpha", () => {
  it("adds an alpha to a token's hex colour", () => {
    expect(withAlpha("#0f3626", 0.5)).toBe("rgba(15, 54, 38, 0.5)")
    expect(withAlpha("#fff", 1)).toBe("rgba(255, 255, 255, 1)")
  })

  it("leaves other colours as they are", () => {
    expect(withAlpha("oklch(0.3 0.1 150)", 0.5)).toBe("oklch(0.3 0.1 150)")
  })
})
