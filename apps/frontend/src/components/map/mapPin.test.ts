import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

import { clusterHtml, PIN_BOX, pinHtml } from "./mapPin"

// Read from disk: Vitest empties CSS imports, even with ?raw.
// (jsdom gives import.meta.url an http: scheme, so the path is from the package root)
const mapCss = readFileSync(resolve(process.cwd(), "src/components/map/map.css"), "utf8")

describe("map.css", () => {
  it("styles Leaflet with tokens only and leaves the tiles as they are", () => {
    expect(mapCss).not.toMatch(/#[0-9a-f]{3,6}\b|rgba?\(/i)
    expect(mapCss).not.toMatch(/filter:/)
  })
})

describe("pinHtml", () => {
  it("colours pins with tokens only", () => {
    for (const variant of ["default", "highlighted", "full"] as const) {
      expect(pinHtml(variant)).not.toMatch(/#[0-9a-f]{3,6}\b|rgb\(/i)
    }
    expect(pinHtml("highlighted")).toContain("fill-primary")
    expect(pinHtml("full")).toContain("fill-muted-foreground")
  })

  it("draws every state one size, 32 × 40 in a 40 × 40 target (#249)", () => {
    for (const variant of ["default", "highlighted", "full"] as const) {
      const html = pinHtml(variant)
      expect(html).toContain('<svg width="32" height="40"')
      expect(html).toContain("width:40px;height:40px")
    }
    expect(PIN_BOX).toEqual({ width: 40, height: 40 })
  })

  // QA-03: the transparent corners of a 40 × 40 box covered the pin beside it
  it("takes taps on the pin's shape only, not on its box", () => {
    for (const variant of ["default", "highlighted", "full", "past"] as const) {
      const box = document.createElement("div")
      box.innerHTML = pinHtml(variant)
      expect(box.firstElementChild).toHaveClass("pointer-events-none")
      expect(box.querySelector("svg")).toHaveClass("pointer-events-none")
      for (const path of box.querySelectorAll("path")) {
        expect(path).toHaveAttribute("pointer-events", "visiblePainted")
      }
    }
  })

  it("grows a selected pin and keeps its tip on the place", () => {
    const html = pinHtml("default", "Deskovky", { isSelected: true })
    expect(html).toContain("scale(1.3)")
    expect(html).toContain("origin-bottom")
    expect(html).toContain("var(--ring)")
    expect(html).toContain("Deskovky")
  })

  it("escapes the label", () => {
    expect(pinHtml("default", "<b>Kvíz</b> & spol.")).toContain(
      "&#60;b&#62;Kvíz&#60;/b&#62; &#38; spol.",
    )
  })
})

describe("clusterHtml", () => {
  it("rings a cluster lime only when an event in it misses people", () => {
    expect(clusterHtml(16, true)).toContain("ring-primary")
    expect(clusterHtml(16, true)).toContain("outline-primary-edge")
    expect(clusterHtml(16, false)).not.toContain("ring-primary")
    expect(clusterHtml(16, false)).not.toMatch(/#[0-9a-f]{3,6}\b|rgb\(/i)
  })
})
