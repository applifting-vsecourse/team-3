import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { authKeys } from "@/lib/auth-keys"
import { renderWithRouter } from "@/test/renderWithRouter"

import { eventKeys } from "@/features/events/api/eventsQueryOptions"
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

  it("a signed-in viewer's cards carry the bookmark, as the list's own (#80)", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    queryClient.setQueryData(authKeys.session(), { user: { id: "u1" } })
    queryClient.setQueryData(eventKeys.savedIds("u1"), ["n1"])

    await renderWithRouter(
      <QueryClientProvider client={queryClient}>
        <NearestBeyond
          events={nearest}
          shown={new Set(["in-list"])}
        />
      </QueryClientProvider>,
    )

    expect(
      await screen.findByRole("button", { name: "Uložit akci Volejbal v Ústí", pressed: true }),
    ).toBeEnabled()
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
