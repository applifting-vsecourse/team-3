import { act, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { RouteAnnouncer } from "./RouteAnnouncer"

describe("RouteAnnouncer (QA-A171)", () => {
  it("says the new page's title after a navigation, not on the first page or a filter", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    document.title = "Akce · HobbyHub"
    const { router } = await renderWithRouter(<RouteAnnouncer />, { url: "/akce" })
    const region = screen.getByRole("status")
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200)
    })
    expect(region).toBeEmptyDOMElement()

    // a filter: the same page
    await act(() => router.navigate({ to: "/akce", search: { q: "volejbal" } }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200)
    })
    expect(region).toBeEmptyDOMElement()

    document.title = "Volejbal na Letné · HobbyHub"
    await act(() => router.navigate({ to: "/akce/$eventId", params: { eventId: "e1" } }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200)
    })
    expect(region).toHaveTextContent("Volejbal na Letné · HobbyHub")
    vi.useRealTimers()
  })
})
