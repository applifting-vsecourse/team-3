import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { AdminReports } from "./AdminReports"

const { api, FakeHTTPError } = vi.hoisted(() => {
  class FakeHTTPError extends Error {
    response: { status: number }
    constructor(status: number, message: string) {
      super(message)
      this.response = { status }
    }
  }
  return { api: { get: vi.fn(), post: vi.fn() }, FakeHTTPError }
})
vi.mock("@/lib/api-client", () => ({ api, HTTPError: FakeHTTPError }))

const reports = [
  {
    id: "r1",
    targetType: "event",
    targetId: "e1",
    targetLabel: "Volejbal na Ladronce",
    targetBlocked: false,
    reason: "spam",
    note: "V popisu prodává permanentky.",
    createdAt: "2026-11-29T10:00:00Z",
    reporter: { id: "u1", name: "Eva Malá" },
  },
  {
    id: "r2",
    targetType: "user",
    targetId: "u9",
    targetLabel: "Spam Spamovič",
    targetBlocked: false,
    reason: "dangerous",
    note: null,
    createdAt: "2026-11-29T11:00:00Z",
    reporter: { id: "u2", name: "Petr Holub" },
  },
]

const show = () =>
  renderWithRouter(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <AdminReports viewerId="admin" />
    </QueryClientProvider>,
  )

beforeEach(() => {
  api.get
    .mockReset()
    .mockReturnValue({ json: () => Promise.resolve({ reports, openCount: reports.length }) })
  api.post.mockReset().mockResolvedValue(undefined)
})

describe("AdminReports (#542)", () => {
  it("lists what was reported, why, the note and who reported it", async () => {
    await show()

    const section = await screen.findByRole("region", { name: "Nahlášení (2)" })
    const [event, user] = within(section).getAllByRole("listitem")
    expect(within(event!).getByRole("link", { name: "Volejbal na Ladronce" })).toHaveAttribute(
      "href",
      "/akce/e1",
    )
    expect(event).toHaveTextContent("Spam nebo podvod")
    expect(event).toHaveTextContent("V popisu prodává permanentky.")
    expect(event).toHaveTextContent("Kdo nahlásil: Eva Malá · 29. 11. 2026")
    expect(within(user!).getByRole("link", { name: "Spam Spamovič" })).toHaveAttribute(
      "href",
      "/uzivatele/u9",
    )
    expect(user).toHaveTextContent("Nebezpečné chování")
    expect(api.get).toHaveBeenCalledWith("admin/reports")
  })

  // review #545: the API lists the oldest 100, the heading counts all open ones
  it("the heading says how many are open in all, not how many are listed", async () => {
    api.get.mockReturnValue({ json: () => Promise.resolve({ reports, openCount: 150 }) })
    await show()

    const section = await screen.findByRole("region", { name: "Nahlášení (150)" })
    expect(within(section).getAllByRole("listitem")).toHaveLength(2)
    expect(section).toHaveTextContent("Zobrazeno nejstarších 2.")
  })

  // review #545: the blocked user's profile is „nenalezeno“, as a deleted account it is a line
  it("a blocked user is named „zablokovaný“, without a link to the profile", async () => {
    api.get.mockReturnValue({
      json: () =>
        Promise.resolve({ reports: [{ ...reports[1], targetBlocked: true }], openCount: 1 }),
    })
    await show()

    const section = await screen.findByRole("region", { name: "Nahlášení (1)" })
    expect(section).toHaveTextContent("Uživatel · Spam Spamovič · zablokovaný")
    expect(within(section).queryByRole("link", { name: "Spam Spamovič" })).not.toBeInTheDocument()
  })

  it("marks a report resolved", async () => {
    await show()

    await userEvent.click(
      await screen.findByRole("button", { name: "Vyřešeno: Volejbal na Ladronce" }),
    )

    expect(api.post).toHaveBeenCalledWith("admin/reports/r1/resolve")
  })

  it("empty: says where reports come from", async () => {
    api.get.mockReturnValue({ json: () => Promise.resolve({ reports: [], openCount: 0 }) })
    await show()

    expect(await screen.findByRole("region", { name: "Nahlášení (0)" })).toHaveTextContent(
      "Nic nečeká.",
    )
  })

  it("a failure offers to try again", async () => {
    api.get.mockReturnValue({ json: () => Promise.reject(new Error("offline")) })
    void show()

    expect(await screen.findByText("Nahlášení se nepodařilo načíst")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Zkusit znovu" })).toBeInTheDocument()
  })
})
