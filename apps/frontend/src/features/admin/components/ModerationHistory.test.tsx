import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import type { HistoryItem } from "@/features/admin/api/historyApi"
import type { ReportQueueSearch } from "@/features/admin/lib/reportQueue"

import { ModerationHistory } from "./ModerationHistory"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api, HTTPError: Error }))

const block: HistoryItem = {
  id: "a1",
  type: "block_user",
  targetType: "user",
  targetId: "u1",
  target: { label: "Karel Svoboda", eventId: null },
  reason: "Výhrůžky účastníkům na akci.",
  reasonKind: "dangerous",
  reportCount: 2,
  at: new Date("2026-11-28T08:14:00.000Z"),
  by: { id: "admin", name: "Hana Kovářová" },
  revertedAt: null,
  revertedBy: null,
  canRevert: true,
}

const dismissal: HistoryItem = {
  ...block,
  id: "a2",
  type: "dismiss_reports",
  reason: "",
  canRevert: false,
}

const reverted: HistoryItem = {
  ...block,
  id: "a3",
  type: "hide_event",
  targetType: "event",
  targetId: "e1",
  target: { label: "Večerní volejbal na Ladronce", eventId: "e1" },
  revertedAt: new Date("2026-11-20T17:06:00.000Z"),
  canRevert: false,
}

const page = (items: HistoryItem[]) => ({ items, total: items.length, page: 1, pageSize: 20 })

const show = (search: ReportQueueSearch = { stav: "historie" }) =>
  renderWithRouter(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ModerationHistory
        viewerId="admin"
        search={search}
      />
    </QueryClientProvider>,
  )

beforeEach(() => {
  api.get
    .mockReset()
    .mockReturnValue({ json: () => Promise.resolve(page([block, dismissal, reverted])) })
  api.post.mockReset().mockReturnValue(Promise.resolve({}))
})

describe("ModerationHistory (#71, Figma S-01hd, S-01h)", () => {
  it("asks for the URL's filters", async () => {
    await show({ stav: "historie", filtr: "uzivatele", obdobi: "7-dni", q: "Karel" })

    await screen.findAllByRole("listitem")
    expect(api.get).toHaveBeenCalledWith("admin/actions", {
      searchParams: { filter: "user", period: "7d", q: "Karel", page: 1 },
    })
  })

  it("each row: what, the target with its link, the reason, the state", async () => {
    await show()

    const rows = await screen.findAllByRole("listitem")
    expect(rows).toHaveLength(3)
    expect(within(rows[0]!).getByText("Blokace uživatele")).toBeInTheDocument()
    expect(within(rows[0]!).getByRole("link", { name: "Karel Svoboda" })).toHaveAttribute(
      "href",
      "/uzivatele/u1",
    )
    expect(rows[0]).toHaveTextContent("Důvod: „Výhrůžky účastníkům na akci.“")
    expect(within(rows[0]!).getAllByText("Platí").length).toBeGreaterThan(0)
    expect(within(rows[1]!).getByText("Zamítnutí nahlášení")).toBeInTheDocument()
    expect(rows[1]).toHaveTextContent("Důvod: bez důvodu")
    expect(within(rows[2]!).getAllByText("Vráceno 20. 11. 18:06").length).toBeGreaterThan(0)
  })

  it("a screen reader hears the column names the header row only shows", async () => {
    await show()

    const rows = await screen.findAllByRole("listitem")
    expect(rows[0]).toHaveTextContent("Kdy:")
    expect(rows[0]).toHaveTextContent("Kdo:")
    expect(rows[0]).toHaveTextContent("Nahlášení:")
    expect(rows[0]).toHaveTextContent("Stav: Platí")
  })

  it("„Vrátit“ only where it can go back, and it reverts once confirmed", async () => {
    await show()

    const buttons = await screen.findAllByRole("button", { name: /^Vrátit/ })
    expect(buttons).toHaveLength(1)
    await userEvent.click(buttons[0]!)
    // a confirmation first: undoing a block lets the person straight back in
    const dialog = await screen.findByRole("dialog", { name: "Vrátit zásah?" })
    expect(within(dialog).getByText(/Karel Svoboda se zase přihlásí/)).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
    await userEvent.click(within(dialog).getByRole("button", { name: "Vrátit" }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith("admin/actions/a1/revert"))
  })

  it("nothing found says so", async () => {
    api.get.mockReturnValue({ json: () => Promise.resolve(page([])) })
    await show({ stav: "historie", q: "nic" })

    expect(await screen.findByText("Nic takového v historii není.")).toBeInTheDocument()
  })
})
