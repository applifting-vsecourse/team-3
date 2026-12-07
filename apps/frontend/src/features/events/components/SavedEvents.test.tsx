import type { ReactElement } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { api } from "@/lib/api-client"
import type * as ApiClient from "@/lib/api-client"
import { renderWithRouter } from "@/test/renderWithRouter"

import { SavedEvents } from "@/features/events/components/MyEvents"
import { aMyEvent } from "@/features/events/test/anEvent"

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClient>()),
  api: { get: vi.fn() },
}))
const get = vi.mocked(api.get)

const asJson = (body: unknown) =>
  ({ json: () => Promise.resolve(JSON.parse(JSON.stringify(body))) }) as never

const renderWithQuery = (ui: ReactElement) =>
  renderWithRouter(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: 0 } } })}>
      {ui}
    </QueryClientProvider>,
  )

// before the fixture's start, Fri 23. 10. 2026 17:30 Prague time
const now = new Date("2026-10-22T10:00:00.000Z")

describe("SavedEvents (Moje › Akce › Uložené, PO-07, #546)", () => {
  beforeEach(() => get.mockReset())

  it("asks for the saved tab and lists the events with their occupancy", async () => {
    get.mockReturnValue(
      asJson([
        aMyEvent({ id: "s1", title: "Lezení", myParticipation: null, missingToMin: 2 }),
        aMyEvent({ id: "s2", title: "Florbal", myParticipation: "approved" }),
      ]),
    )

    await renderWithQuery(
      <SavedEvents
        viewerId="u1"
        now={now}
      />,
    )

    const section = await screen.findByRole("region", { name: "Uložené (2)" })
    const [lezeni, florbal] = within(section).getAllByRole("listitem")
    expect(within(lezeni!).getByRole("link", { name: "Lezení" })).toHaveAttribute(
      "href",
      "/akce/s1",
    )
    // not mine yet: the card's own occupancy badge, as on /akce
    expect(within(lezeni!).getByText("Chybí 2")).toBeInTheDocument()
    // a place taken after all says so, with whether it happens (#538)
    expect(within(florbal!).getByText("Jdu · koná se")).toBeInTheDocument()
    expect(get).toHaveBeenCalledWith("me/events", { searchParams: { tab: "saved" } })
  })

  it("empty, it says how to save one and where to look", async () => {
    get.mockReturnValue(asJson([]))

    await renderWithQuery(<SavedEvents viewerId="u1" />)

    expect(
      await screen.findByText(
        "Zatím nemáš nic uloženého. Akci, o které přemýšlíš, si ulož ikonou záložky na kartě nebo na detailu – místo tím nezabereš.",
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Projít akce" })).toHaveAttribute("href", "/akce")
  })

  it("on an error offers to try again", async () => {
    get.mockReturnValueOnce({ json: () => Promise.reject(new Error("offline")) } as never)
    get.mockReturnValue(asJson([]))

    await renderWithQuery(<SavedEvents viewerId="u1" />)

    expect(await screen.findByText("Akce se nepodařilo načíst")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Zkusit znovu" }))
    expect(await screen.findByText(/Zatím nemáš nic uloženého/)).toBeInTheDocument()
  })

  it("past and cancelled ones stay below on the past card, without a rating (#80, Figma C-08)", async () => {
    get.mockReturnValue(
      asJson([
        aMyEvent({ id: "s1", title: "Lezení", myParticipation: null }),
        aMyEvent({ id: "s2", title: "Florbal", status: "cancelled" }),
        aMyEvent({
          id: "s3",
          title: "Běh",
          startsAt: new Date("2026-10-20T16:00:00.000Z"),
          missingToMin: 0,
        }),
      ]),
    )

    await renderWithQuery(
      <SavedEvents
        viewerId="u1"
        now={now}
      />,
    )

    const ahead = await screen.findByRole("region", { name: "Uložené (1)" })
    expect(within(ahead).getByRole("link", { name: "Lezení" })).toBeInTheDocument()
    const gone = screen.getByRole("region", { name: "Proběhlé a zrušené (2)" })
    const [florbal, beh] = within(gone).getAllByRole("listitem")
    expect(within(florbal!).getByText("Zrušeno")).toBeInTheDocument()
    expect(within(florbal!).getByText("Akce se nekonala")).toBeInTheDocument()
    expect(within(beh!).getByText("Proběhlo")).toBeInTheDocument()
    expect(within(beh!).getByText(/^Sešl/)).toBeInTheDocument()
    // a bookmark isn't a visit: nothing to rate
    expect(within(gone).queryByText(/Ohodnotit|tvoje ★/)).not.toBeInTheDocument()
  })
})
