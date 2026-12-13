import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { StatsView } from "./StatsView"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api, HTTPError: Error }))

const stats = {
  openReports: { count: 9, targets: 6, oldestAt: "2026-12-05T10:00:00Z" },
  eventsThisWeek: { count: 128, lastWeek: 114 },
  newEvents: { count: 46, organizers: 39, groups: 6 },
  newUsers: { count: 23, total: 189, blocked: 1 },
  resolution: { averageHours: 33.6, total: 21, withinGoal: 18 },
  weekly: Array.from({ length: 8 }, (_, i) => ({
    weekStart: new Date(Date.UTC(2026, 9, 12 + i * 7, 22)).toISOString(),
    count: 30 + i * 2,
  })),
  activities: [
    { name: "Běh", count: 61 },
    { name: "Volejbal", count: 48 },
  ],
  places: [{ name: "Praha", count: 142 }],
  decisions: {
    total: 14,
    deactivations: 6,
    blocks: 3,
    dismissals: 5,
    deletedRatings: 0,
    reverted: 1,
  },
  lastAction: {
    id: "m1",
    type: "dismiss_reports",
    targetType: "user",
    targetId: "u1",
    target: { label: "Jana Malá", eventId: null },
    reason: "",
    reasonKind: null,
    reportCount: 1,
    at: "2026-12-03T15:40:00Z",
    by: { id: "a1", name: "Hana Kovářová" },
    revertedAt: null,
    revertedBy: null,
    canRevert: false,
  },
}

const show = async () => {
  api.get.mockReturnValue({ json: () => Promise.resolve(stats) })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await renderWithRouter(
    <QueryClientProvider client={queryClient}>
      <StatsView viewerId="a1" />
    </QueryClientProvider>,
  )
  await screen.findByText("Otevřená nahlášení")
}

describe("StatsView (#353, Figma S-03)", () => {
  it("the figures with their lines", async () => {
    await show()

    expect(api.get).toHaveBeenCalledWith("admin/stats")
    expect(screen.getByText("na 6 cílech", { exact: false })).toBeInTheDocument()
    expect(screen.getByText("128")).toBeInTheDocument()
    expect(screen.getByText("+12 % proti minulému týdnu")).toBeInTheDocument()
    expect(screen.getByText("od 39 organizátorů a 6 skupin")).toBeInTheDocument()
    expect(screen.getByText("1,4 dne")).toBeInTheDocument()
    expect(screen.getByText("86 %")).toBeInTheDocument()
    expect(screen.getByText("z 21 nahlášení za 30 dní")).toBeInTheDocument()
    expect(screen.getByText("6 deaktivací · 3 blokace · 5 zamítnutí")).toBeInTheDocument()
  })

  it("the charts read as lists, with the weeks and counts", async () => {
    await show()

    expect(screen.getByRole("heading", { name: "Jak se pořádá" })).toBeInTheDocument()
    const lists = screen.getAllByRole("list")
    expect(within(lists[0]!).getAllByRole("listitem")).toHaveLength(8)
    expect(within(lists[0]!).getByText("Týden od 13.10.: 30")).toBeInTheDocument()
    expect(within(lists[1]!).getByText("Běh")).toBeInTheDocument()
  })

  it("the last intervention links its target and the whole history", async () => {
    await show()

    expect(screen.getByRole("link", { name: "Jana Malá" })).toHaveAttribute("href", "/uzivatele/u1")
    expect(screen.getByRole("link", { name: "Celá historie zásahů" })).toHaveAttribute(
      "href",
      "/sprava?stav=historie",
    )
  })
})
