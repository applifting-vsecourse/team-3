import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { api } from "@/lib/api-client"
import type * as ApiClient from "@/lib/api-client"
import { renderWithRouter } from "@/test/renderWithRouter"

import type { MyEvent } from "@/features/events/api/eventSchemas"
import { NextEvents } from "@/features/events/components/NextEvents"
import { aMyEvent } from "@/features/events/test/anEvent"

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClient>()),
  api: { get: vi.fn() },
}))
const get = vi.mocked(api.get)

// Thursday 22. 10. 2026, as in Figma A-01p
const now = new Date("2026-10-22T10:00:00.000Z")

const answer = (events: MyEvent[]) =>
  get.mockReturnValue({
    json: () => Promise.resolve(JSON.parse(JSON.stringify(events))),
  } as never)

const renderSection = () =>
  renderWithRouter(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: 0 } } })}>
      <NextEvents
        viewerId="u1"
        now={now}
      />
    </QueryClientProvider>,
  )

const at = (iso: string) => new Date(iso)

describe("NextEvents (N42)", () => {
  beforeEach(() => get.mockReset())

  it("the soonest three one goes to or waits for, each under its day, and a link to Moje akce", async () => {
    answer([
      aMyEvent({ id: "a", title: "Florbal", startsAt: at("2026-10-29T16:00:00.000Z") }),
      aMyEvent({ id: "b", title: "Volejbal", startsAt: at("2026-10-24T16:00:00.000Z") }),
      aMyEvent({ id: "c", title: "Běh", startsAt: at("2026-11-05T16:00:00.000Z") }),
      aMyEvent({
        id: "d",
        title: "Deskovky",
        startsAt: at("2026-10-25T16:00:00.000Z"),
        myParticipation: "pending",
      }),
    ])
    await renderSection()

    const section = await screen.findByRole("region", { name: "Tvoje nejbližší akce" })
    expect(
      within(section)
        .getAllByRole("heading", { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(["Volejbal", "Deskovky", "Florbal"])
    expect(within(section).getByText("Sobota 24.")).toBeInTheDocument()
    expect(within(section).getByText("· příští týden")).toBeInTheDocument()
    // a phone has two
    expect(within(section).getAllByRole("listitem")[2]).toHaveClass("max-md:hidden")
    expect(within(section).getByText("Čeká na schválení")).toBeInTheDocument()
    expect(within(section).getAllByRole("link", { name: /Všechny moje akce/ })[0]).toHaveAttribute(
      "href",
      "/moje/akce",
    )
  })

  it("nothing to go to — only a full event waited for, or a cancelled one: no section", async () => {
    answer([
      aMyEvent({ id: "w", myParticipation: null, isOnWaitlist: true }),
      aMyEvent({ id: "x", status: "cancelled" }),
    ])
    const { container } = await renderSection()

    await vi.waitFor(() => expect(get).toHaveBeenCalled())
    expect(screen.queryByRole("heading", { name: "Tvoje nejbližší akce" })).toBeNull()
    expect(container).toBeEmptyDOMElement()
  })
})
