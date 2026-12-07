import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { NearestBeyond } from "@/features/events/components/NearestBeyond"
import { anEvent } from "@/features/events/test/anEvent"

describe("NearestBeyond (QA-A004)", () => {
  const nearest = [
    anEvent({ id: "in-list", title: "Plavání v Třebové", distanceKm: 0.4 }),
    anEvent({ id: "n1", title: "Volejbal v Ústí", distanceKm: 6.2 }),
    anEvent({ id: "n2", title: "Deskovky v Lanškrouně", distanceKm: 14.8 }),
  ]

  it("the nearest events the list doesn't have, under their own heading, by distance", async () => {
    await renderWithRouter(
      <NearestBeyond
        events={nearest}
        shown={new Set(["in-list"])}
      />,
    )

    const section = screen.getByRole("region", { name: "Další akce v okolí" })
    const titles = Array.from(section.querySelectorAll("h3"), (title) => title.textContent)
    expect(titles).toEqual(["Volejbal v Ústí", "Deskovky v Lanškrouně"])
  })

  it("nothing beyond the list, or not loaded yet: no section", async () => {
    const { unmount } = await renderWithRouter(
      <NearestBeyond
        events={nearest.slice(0, 1)}
        shown={new Set(["in-list"])}
      />,
    )
    expect(screen.queryByRole("region", { name: "Další akce v okolí" })).toBeNull()
    unmount()

    await renderWithRouter(
      <NearestBeyond
        events={undefined}
        shown={new Set()}
      />,
    )
    expect(screen.queryByRole("region", { name: "Další akce v okolí" })).toBeNull()
  })
})
