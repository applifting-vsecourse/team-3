import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, waitFor, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { api } from "@/lib/api-client"
import { renderWithRouter } from "@/test/renderWithRouter"

import type { PublicEvent } from "@/features/events/api/eventSchemas"
import { similarEventsQueryOptions } from "@/features/events/api/eventsQueryOptions"
import { SimilarEvents } from "@/features/events/components/SimilarEvents"
import { anEvent, anEventDetail } from "@/features/events/test/anEvent"

vi.mock("@/lib/api-client", () => ({ api: { get: vi.fn() } }))

const render = async (events: PublicEvent[] | "error") => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  if (events === "error") {
    vi.mocked(api.get).mockReturnValue({
      json: () => Promise.reject(new Error("500")),
    } as never)
  } else {
    queryClient.setQueryData(similarEventsQueryOptions("e1", "u1").queryKey, events)
  }
  await renderWithRouter(
    <QueryClientProvider client={queryClient}>
      <SimilarEvents
        event={anEventDetail({ id: "e1" })}
        viewerId="u1"
      />
    </QueryClientProvider>,
  )
  return queryClient
}

// #351
describe("SimilarEvents", () => {
  it("lists the similar events as the lists' cards, each opening its own detail", async () => {
    await render([
      anEvent({ id: "e2", title: "Středeční deskovky" }),
      anEvent({ id: "e3", title: "Deskovky v Karlíně" }),
    ])

    const section = screen.getByRole("region", { name: "Podobné akce" })
    expect(within(section).getAllByRole("listitem")).toHaveLength(2)
    expect(within(section).getByRole("link", { name: /Středeční deskovky/ })).toHaveAttribute(
      "href",
      "/akce/e2",
    )
    expect(
      within(section).getByRole("heading", { level: 3, name: /Deskovky v Karlíně/ }),
    ).toBeVisible()
  })

  it("ends each card's line with the distance from this event (Figma A-05v)", async () => {
    await render([anEvent({ id: "e2", title: "Středeční deskovky", distanceKm: 2.1 })])

    const card = screen.getByRole("article")
    expect(within(card).getByText(/2,1 km/)).toBeVisible()
  })

  it("links to the whole list: /akce with the activity in the event's locality", async () => {
    const event = anEventDetail()
    await render([anEvent({ id: "e2" })])

    const link = screen.getByRole("link", { name: "Další podobné akce v Akcích" })
    const href = new URL(link.getAttribute("href") ?? "", "http://localhost")
    expect(href.pathname).toBe("/akce")
    expect(href.searchParams.get("lokalita")).toBe(event.locality.slug)
    expect(href.searchParams.get("aktivita")).toBe(event.activity.slug)
  })

  it("draws nothing when there is nothing similar", async () => {
    await render([])

    expect(screen.queryByRole("region", { name: "Podobné akce" })).not.toBeInTheDocument()
    expect(screen.queryByText("Podobné akce")).not.toBeInTheDocument()
  })

  it("draws no error either: the section is an extra", async () => {
    const queryClient = await render("error")
    // the request has failed by now: without this the check would run before it could show anything
    await waitFor(() =>
      expect(
        queryClient.getQueryState(similarEventsQueryOptions("e1", "u1").queryKey)?.status,
      ).toBe("error"),
    )

    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    expect(screen.queryByText("Podobné akce")).not.toBeInTheDocument()
  })
})
