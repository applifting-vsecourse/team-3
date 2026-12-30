import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { PlacementsSection } from "./PlacementsSection"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api }))

const now = new Date("2026-10-23T10:00:00.000Z")

const aPlacement = (overrides: Record<string, unknown> = {}) => ({
  id: "t1",
  kind: "topping",
  event: { id: "e1", title: "Večerní běh" },
  startsAt: "2026-10-22T10:00:00.000Z",
  endsAt: "2026-10-25T10:00:00.000Z",
  isRunning: true,
  ...overrides,
})
const anEnded = (id: string, title: string) =>
  aPlacement({
    id,
    event: { id: `e-${id}`, title },
    startsAt: "2026-10-09T10:00:00.000Z",
    endsAt: "2026-10-12T10:00:00.000Z",
    isRunning: false,
  })

const answer = (body: unknown) => api.get.mockReturnValue({ json: () => Promise.resolve(body) })

const renderSection = () =>
  renderWithRouter(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <PlacementsSection
        viewerId="u1"
        now={now}
      />
    </QueryClientProvider>,
  )

describe("PlacementsSection in Můj profil", () => {
  beforeEach(() => {
    api.get.mockReset()
  })

  it("what runs and until when, then what is over; a row opens the event", async () => {
    answer({
      hasOwnEvent: true,
      placements: [
        aPlacement(),
        aPlacement({
          id: "p1",
          kind: "promotion",
          event: { id: "e2", title: "Deskovky" },
          endsAt: "2026-10-24T10:00:00.000Z",
        }),
        anEnded("t0", "Volejbal"),
      ],
    })
    await renderSection()

    const running = within(await screen.findByRole("list", { name: "Právě běží" }))
    expect(running.getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Večerní běhTopováno do 25. 10.",
      "DeskovkyPromováno do 24. 10.",
    ])
    expect(running.getByRole("link", { name: /^Večerní běh/ })).toHaveAttribute("href", "/akce/e1")
    const ended = within(screen.getByRole("list", { name: "Skončilo" }))
    expect(ended.getByRole("link")).toHaveTextContent("VolejbalTopováno 9. – 12. 10.")
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
    expect(api.get).toHaveBeenCalledWith("premium/me/placements")
  })

  it("older ones are behind „Zobrazit starší“, which keeps the focus", async () => {
    answer({
      hasOwnEvent: true,
      placements: ["a", "b", "c", "d", "e", "f"].map((id) => anEnded(id, `Akce ${id}`)),
    })
    await renderSection()

    const toggle = await screen.findByRole("button", { name: "Zobrazit starší (4)" })
    expect(screen.getAllByRole("link")).toHaveLength(2)
    expect(screen.queryByRole("list", { name: "Právě běží" })).not.toBeInTheDocument()

    await userEvent.click(toggle)

    expect(screen.getAllByRole("link")).toHaveLength(6)
    expect(screen.getByRole("button", { name: "Zobrazit méně" })).toHaveFocus()
  })

  it("nothing yet: where it is switched on", async () => {
    answer({ hasOwnEvent: true, placements: [] })
    await renderSection()

    expect(
      await screen.findByText("Zatím nic netopuješ ani nepromuješ. Zapneš to v detailu své akce."),
    ).toBeInTheDocument()
  })

  it("without an event of my own the section isn't there", async () => {
    answer({ hasOwnEvent: false, placements: [] })
    await renderSection()

    await waitFor(() => expect(api.get).toHaveBeenCalled())
    expect(screen.queryByRole("region")).not.toBeInTheDocument()
  })

  it("an error has a way to try again", async () => {
    api.get.mockReturnValue({ json: () => Promise.reject(new Error("offline")) })
    await renderSection()

    expect(await screen.findByText("Přehled se nepodařilo načíst.")).toBeInTheDocument()
    answer({ hasOwnEvent: true, placements: [aPlacement()] })
    await userEvent.click(screen.getByRole("button", { name: "Zkusit znovu" }))

    expect(await screen.findByRole("link", { name: /^Večerní běh/ })).toBeInTheDocument()
  })
})
