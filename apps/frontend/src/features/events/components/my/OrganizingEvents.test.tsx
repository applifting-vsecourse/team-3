import type { ReactElement } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { api } from "@/lib/api-client"
import type * as ApiClient from "@/lib/api-client"
import { renderWithRouter } from "@/test/renderWithRouter"

import { aMyEvent } from "@/features/events/test/anEvent"

import { OrganizingEvents } from "./OrganizingEvents"

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClient>()),
  api: { get: vi.fn() },
}))
const get = vi.mocked(api.get)

// what the API sends: dates as ISO strings
const asJson = (body: unknown) =>
  ({ json: () => Promise.resolve(JSON.parse(JSON.stringify(body))) }) as never

const renderWithQuery = (ui: ReactElement) =>
  renderWithRouter(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: 0 } } })}>
      {ui}
    </QueryClientProvider>,
  )

describe("OrganizingEvents", () => {
  beforeEach(() => get.mockReset())

  const organized = (overrides: Parameters<typeof aMyEvent>[0]) =>
    aMyEvent({ myParticipation: null, pendingRequests: 0, ...overrides })

  it("puts the upcoming events apart from the cancelled ones (C-02, 4. 11.)", async () => {
    get.mockReturnValue(
      asJson([
        organized({ id: "e1", title: "Deskovky" }),
        organized({ id: "e2", title: "Fotovycházka", status: "cancelled" }),
      ]),
    )

    await renderWithQuery(<OrganizingEvents viewerId="u1" />)

    const upcoming = await screen.findByRole("region", { name: "Nadcházející (1)" })
    expect(upcoming).toHaveTextContent("Deskovky")
    expect(screen.getByRole("region", { name: "Zrušené (1)" })).toHaveTextContent("Fotovycházka")
  })

  it("opens each event's detail and counts its requests on the card", async () => {
    get.mockReturnValue(
      asJson([
        organized({ id: "e1", title: "Deskovky", approvedCount: 4, pendingRequests: 2 }),
        organized({ id: "e2", title: "Fotovycházka", status: "cancelled" }),
      ]),
    )

    await renderWithQuery(<OrganizingEvents viewerId="u1" />)

    const [deskovky, foto] = await screen.findAllByRole("listitem")
    expect(within(deskovky!).getByRole("link", { name: "Deskovky" })).toHaveAttribute(
      "href",
      "/akce/e1",
    )
    expect(within(deskovky!).getByText("4 z 12 · min. 4 · 2 žádosti")).toBeInTheDocument()
    expect(within(foto!).getByText("Zrušeno")).toBeInTheDocument()

    expect(get).toHaveBeenCalledWith("me/events", { searchParams: { tab: "organizing" } })
  })

  it("leaves „chybí“ to the badge, the line has the count and the minimum (#189)", async () => {
    get.mockReturnValue(
      asJson([organized({ title: "Deskovky", approvedCount: 3, missingToMin: 1 })]),
    )

    await renderWithQuery(<OrganizingEvents viewerId="u1" />)

    const [deskovky] = (await screen.findAllByRole("listitem")) as [HTMLElement]
    expect(within(deskovky).getByText("Chybí 1")).toBeInTheDocument()
    expect(within(deskovky).getByText("3 z 12 · min. 4")).toBeInTheDocument()
    expect(within(deskovky).queryByText(/chybí 1 ·/)).not.toBeInTheDocument()
  })

  // „Vyžaduje pozornost“ is the page's (#536): it comes in once the events are, even with none
  it.each([
    ["with events", [organized({ title: "Deskovky" })]],
    ["with none", []],
  ])("shows the attention block above the list once the events are in (%s)", async (_, events) => {
    get.mockReturnValue(asJson(events))

    await renderWithQuery(
      <OrganizingEvents
        viewerId="u1"
        attention={<p>Vyžaduje pozornost</p>}
      />,
    )

    expect(await screen.findByText("Vyžaduje pozornost")).toBeInTheDocument()
  })

  it("no attention block while loading or after an error", async () => {
    get.mockReturnValue({ json: () => Promise.reject(new Error("500")) } as never)

    await renderWithQuery(
      <OrganizingEvents
        viewerId="u1"
        attention={<p>Vyžaduje pozornost</p>}
      />,
    )

    expect(screen.queryByText("Vyžaduje pozornost")).not.toBeInTheDocument()
    expect(await screen.findByRole("button", { name: "Zkusit znovu" })).toBeInTheDocument()
    expect(screen.queryByText("Vyžaduje pozornost")).not.toBeInTheDocument()
  })

  it("with nothing organized says so in one sentence", async () => {
    get.mockReturnValue(asJson([]))

    await renderWithQuery(<OrganizingEvents viewerId="u1" />)

    expect(await screen.findByText("Zatím nepořádáš žádnou akci")).toBeInTheDocument()
    expect(screen.getByText("Stačí název, místo a čas – parta se sejde.")).toBeInTheDocument()
  })
})
