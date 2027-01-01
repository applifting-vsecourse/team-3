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
  event: { id: "e1", title: "Večerní běh", imageKey: null, activity: { slug: "beh" } },
  startsAt: "2026-10-22T10:00:00.000Z",
  endsAt: "2026-10-25T10:00:00.000Z",
  isRunning: true,
  isRefunded: false,
  newPeople: 0,
  pendingCount: 0,
  missingToMin: 0,
  canMakeVisible: false,
  ...overrides,
})
const anEnded = (id: string, title: string, overrides: Record<string, unknown> = {}) =>
  aPlacement({
    id,
    event: { id: `e-${id}`, title, imageKey: null, activity: { slug: "beh" } },
    startsAt: "2026-10-09T10:00:00.000Z",
    endsAt: "2026-10-12T10:00:00.000Z",
    isRunning: false,
    ...overrides,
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

const heading = "Topované a promované akce"

describe("PlacementsSection: my topped and promoted events", () => {
  beforeEach(() => {
    api.get.mockReset()
  })

  it("what runs, until when and how many people joined; a row opens the event", async () => {
    answer({
      hasOwnEvent: true,
      placements: [
        aPlacement({ newPeople: 3 }),
        aPlacement({
          id: "p1",
          kind: "promotion",
          event: {
            id: "e2",
            title: "Deskovky",
            imageKey: "img1",
            activity: { slug: "deskove-hry" },
          },
          endsAt: "2026-10-24T10:00:00.000Z",
          newPeople: 1,
        }),
      ],
    })
    await renderSection()

    const running = within(await screen.findByRole("list", { name: heading }))
    expect(running.getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Večerní běhTopováno do ne 25. 10.+3noví lidé",
      "DeskovkyPromováno do so 24. 10.+1nový člověk",
    ])
    expect(running.getByRole("link", { name: /^Večerní běh/ })).toHaveAttribute("href", "/akce/e1")
    expect(screen.getByText("Noví lidé jsou ti, kdo se přihlásili od zapnutí.")).toBeInTheDocument()
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
    expect(api.get).toHaveBeenCalledWith("premium/me/placements")
  })

  it("the event's own image, else its activity's photo", async () => {
    answer({
      hasOwnEvent: true,
      placements: [
        aPlacement({
          event: { id: "e2", title: "Deskovky", imageKey: "img1", activity: { slug: "beh" } },
        }),
      ],
    })
    const { container } = await renderSection()

    await screen.findByRole("link", { name: /^Deskovky/ })
    expect(container.querySelector("img")?.getAttribute("src")).toMatch(/images\/img1$/)
  })

  it("nobody new but requests waiting: says that", async () => {
    answer({ hasOwnEvent: true, placements: [aPlacement({ pendingCount: 2 })] })
    await renderSection()

    expect(await screen.findByRole("link", { name: /^Večerní běh/ })).toHaveTextContent(
      "2žádosti čekají",
    )
  })

  it.each([1, 2, 3])(
    "shows waiting requests on a finished offer even with the action present (%i)",
    async (pendingCount) => {
      answer({
        hasOwnEvent: true,
        placements: [anEnded("t0", "Běh", { canMakeVisible: true, missingToMin: 2, pendingCount })],
      })
      await renderSection()
      const detail = await screen.findByRole("link", { name: /^Běh/ })
      expect(detail).toHaveAttribute("href", "/akce/e-t0")
      expect(detail).toHaveTextContent(
        pendingCount === 1 ? "1 žádost čeká" : pendingCount + " žádosti čekají",
      )
      const action = screen.getByRole("link", { name: "Zviditelnit akci" })
      expect(action).toHaveAttribute("href", "/akce/e-t0?propagovat=1")
      expect(action).toHaveAttribute("data-variant", pendingCount >= 2 ? "outline" : "default")
    },
  )

  it("over on an event still short of people: first, with „Zviditelnit akci“ to its dialog", async () => {
    answer({
      hasOwnEvent: true,
      placements: [
        anEnded("t0", "Úniková hra", { canMakeVisible: true, missingToMin: 1, newPeople: 2 }),
        aPlacement(),
      ],
    })
    await renderSection()

    const rows = within(await screen.findByRole("list", { name: heading })).getAllByRole("listitem")
    expect(rows).toHaveLength(2)
    const offered = within(rows[0]!)
    expect(offered.getByText("Topování skončilo, chybí 1 do minima")).toBeInTheDocument()
    // one thing on the right: the button, not the count
    expect(offered.queryByText("noví lidé")).not.toBeInTheDocument()
    const button = offered.getByRole("link", { name: "Zviditelnit akci" })
    expect(button).toHaveAttribute("href", "/akce/e-t0?propagovat=1")
    expect(within(rows[1]!).queryByRole("link", { name: "Zviditelnit akci" })).toBeNull()
  })

  it("what is over is folded under „Zobrazit skončené“, which keeps the focus", async () => {
    answer({
      hasOwnEvent: true,
      placements: [
        aPlacement(),
        anEnded("a", "Volejbal", { newPeople: 4 }),
        anEnded("b", "Badminton", { kind: "promotion" }),
      ],
    })
    await renderSection()

    const toggle = await screen.findByRole("button", { name: "Zobrazit skončené" })
    expect(toggle).toHaveAttribute("aria-expanded", "false")
    expect(screen.getAllByRole("link")).toHaveLength(1)

    await userEvent.click(toggle)

    const ended = within(screen.getByRole("list", { name: "Skončené" }))
    expect(ended.getAllByRole("link").map((link) => link.textContent)).toEqual([
      "VolejbalTopováno 9.–12. 10.+4noví lidé",
      "BadmintonPromováno 9.–12. 10.0nových lidí",
    ])
    const hide = screen.getByRole("button", { name: "Skrýt skončené" })
    expect(hide).toHaveFocus()
    expect(hide).toHaveAttribute("aria-expanded", "true")

    await userEvent.click(hide)

    expect(screen.getAllByRole("link")).toHaveLength(1)
  })

  it("a cancelled event says its topping came back", async () => {
    answer({
      hasOwnEvent: true,
      placements: [anEnded("a", "Fotovycházka", { isRefunded: true })],
    })
    await renderSection()

    await userEvent.click(await screen.findByRole("button", { name: "Zobrazit skončené" }))

    expect(screen.getByText("Akce je zrušená, topování se ti vrátilo")).toBeInTheDocument()
  })

  it("nothing yet: where it is switched on", async () => {
    answer({ hasOwnEvent: true, placements: [] })
    await renderSection()

    expect(
      await screen.findByText("Zatím nic netopuješ ani nepromuješ. Zapneš to v detailu své akce."),
    ).toBeInTheDocument()
  })

  it("an event I handed over keeps its row, without its people", async () => {
    answer({ hasOwnEvent: true, placements: [aPlacement({ newPeople: null })] })
    await renderSection()

    expect(await screen.findByRole("link", { name: /^Večerní běh/ })).toHaveTextContent(
      /^Večerní běhTopováno do ne 25\. 10\.$/,
    )
  })

  it("without an event of my own the section isn't there, whatever I once paid for", async () => {
    answer({ hasOwnEvent: false, placements: [aPlacement({ newPeople: null })] })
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
