import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import type { ReportQueueSearch } from "@/features/admin/lib/reportQueue"

import { ReportQueue } from "./ReportQueue"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api, HTTPError: Error }))

const person = (id: string, name: string) => ({ id, name, isGone: false })
const report = (id: string, name: string, reason = "spam", note: string | null = null) => ({
  id,
  reason,
  note,
  createdAt: "2026-12-01T18:12:00Z",
  reporter: { id: `u-${id}`, name },
  reported: null,
})

const eventTarget = {
  targetType: "event",
  targetId: "e1",
  targetLabel: "Zaručený výdělek – běh pro investory",
  targetState: "active",
  rating: null,
  context: {
    kind: "event",
    startsAt: "2026-12-06T08:00:00Z",
    locality: "Praha 7",
    approvedCount: 3,
    maxParticipants: 20,
    status: "published",
  },
  responsible: { ...person("org", "Marek Dvořák"), role: "organizer", isAdmin: false },
  count: 3,
  reasons: [
    { reason: "spam", count: 2 },
    { reason: "other", count: 1 },
  ],
  reports: [
    report("r1", "Pavla Veselá", "spam", "Na místě rozdávali letáky na kryptoměny."),
    report("r2", "Jiří Kolář"),
    report("r3", "Hana Pokorná", "other"),
  ],
  oldestAt: "2026-12-01T18:12:00Z",
  closed: null,
  otherOpen: 1,
  earlier: null,
}

const userTarget = {
  ...eventTarget,
  targetType: "user",
  targetId: "u9",
  targetLabel: "Výhodné půjčky CZ",
  targetState: "blocked",
  context: { kind: "user", since: "2026-11-01T10:00:00Z" },
  responsible: null,
  count: 1,
  reasons: [{ reason: "spam", count: 1 }],
  reports: [report("r4", "Jana Malá")],
  otherOpen: 0,
}

const queue = (targets: unknown[], status: "open" | "resolved" = "open") => ({
  targets,
  total: targets.length,
  page: 1,
  pageSize: 20,
  counts: { open: status === "open" ? 4 : 0, resolved: 2, rejected: 0 },
  open: { reports: 4, targets: 2, oldestAt: "2026-12-01T18:12:00Z" },
})

const decisions = vi.fn((target: { targetId: string }) => (
  <button type="button">Rozhodnout {target.targetId}</button>
))

const show = (search: ReportQueueSearch = {}) =>
  renderWithRouter(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ReportQueue
        viewerId="admin"
        search={search}
        decisions={decisions}
      />
    </QueryClientProvider>,
  )

beforeEach(() => {
  api.get
    .mockReset()
    .mockReturnValue({ json: () => Promise.resolve(queue([eventTarget, userTarget])) })
  api.post.mockReset().mockReturnValue({ json: () => Promise.resolve({ dismissed: 4 }) })
  decisions.mockClear()
})

describe("ReportQueue (#71, Figma S-01d)", () => {
  it("one row per target: what, why, how many, who and how long it waits", async () => {
    await show()

    const [event] = await screen.findAllByRole("listitem")
    expect(
      within(event!).getByRole("link", { name: "Zaručený výdělek – běh pro investory" }),
    ).toHaveAttribute("href", "/akce/e1")
    expect(event).toHaveTextContent("Spam nebo podvod 2× · Něco jiného")
    expect(event).toHaveTextContent("3 nahlášení")
    expect(event).toHaveTextContent("Pavla V., Jiří K., Hana P.")
    expect(api.get).toHaveBeenCalledWith("admin/reports", {
      searchParams: { status: "open", type: "all", sort: "oldest", page: 1 },
    })
  })

  it("a blocked user is named with its state, with no link to a profile that is gone", async () => {
    await show()

    const [, user] = await screen.findAllByRole("listitem")
    expect(within(user!).queryByRole("link", { name: "Výhodné půjčky CZ" })).toBeNull()
    expect(user).toHaveTextContent("Zablokováno")
  })

  it("expanded: what people wrote, the context and the decision for all the reports", async () => {
    await show({ otevreny: "event:e1" })

    const [event] = await screen.findAllByRole("listitem")
    expect(within(event!).getByRole("button", { name: /^Sbalit:/ })).toHaveAttribute(
      "aria-expanded",
      "true",
    )
    expect(event).toHaveTextContent("„Na místě rozdávali letáky na kryptoměny.“")
    expect(event).toHaveTextContent("Bez komentáře")
    expect(event).toHaveTextContent("Praha 7 · 3 z 20")
    expect(event).toHaveTextContent(
      "Pořádá Marek Dvořák · 1 další otevřené nahlášení u stejného člověka",
    )
    expect(event).toHaveTextContent("Dřív: žádný zásah")
    expect(within(event!).getByRole("link", { name: "Profil organizátora" })).toHaveAttribute(
      "href",
      "/uzivatele/org",
    )
    expect(event).toHaveTextContent("Rozhodnutí vyřídí všechna 3 nahlášení")
    expect(within(event!).getByRole("button", { name: "Rozhodnout e1" })).toBeInTheDocument()
  })

  it("„Zamítnout vybrané“ dismisses the picked targets at once", async () => {
    await show()

    const bulk = await screen.findByRole("button", { name: "Zamítnout vybrané" })
    expect(bulk).toBeDisabled()
    await userEvent.click(
      screen.getByRole("checkbox", { name: "Vybrat: Zaručený výdělek – běh pro investory" }),
    )
    expect(screen.getByText("Vybráno 1")).toBeInTheDocument()
    await userEvent.click(bulk)
    const dialog = await screen.findByRole("dialog", { name: "Zamítnout nahlášení?" })
    await userEvent.type(within(dialog).getByRole("textbox"), "Bez porušení.")
    await userEvent.click(within(dialog).getByRole("button", { name: "Zamítnout" }))

    expect(api.post).toHaveBeenCalledWith("admin/reports/dismiss", {
      json: { targets: [{ targetType: "event", targetId: "e1" }], reason: "Bez porušení." },
    })
  })

  it("Vyřízená: when it was decided and by whom, no checkboxes and no decision", async () => {
    api.get.mockReturnValue({
      json: () =>
        Promise.resolve(
          queue(
            [
              {
                ...eventTarget,
                closed: { at: "2026-12-05T09:00:00Z", by: { id: "a", name: "Správce" } },
              },
            ],
            "resolved",
          ),
        ),
    })
    await show({ stav: "vyrizena", otevreny: "event:e1" })

    const [event] = await screen.findAllByRole("listitem")
    expect(event).toHaveTextContent("Rozhodnuto 5. 12. 2026 · Správce")
    expect(screen.queryByRole("checkbox")).toBeNull()
    expect(screen.queryByRole("button", { name: "Zamítnout vybrané" })).toBeNull()
    expect(decisions).not.toHaveBeenCalled()
  })

  it("a rating says who wrote it and what was reported when its text changed since (#67)", async () => {
    api.get.mockReturnValue({
      json: () =>
        Promise.resolve(
          queue([
            {
              ...eventTarget,
              targetType: "rating",
              targetId: "ra1",
              targetLabel: "Deskovky",
              context: null,
              rating: {
                stars: 2,
                organizerStars: 1,
                comment: "Upraveno.",
                author: person("p2", "Lukáš Černý"),
                participant: null,
                isOnPublicProfile: false,
                event: { id: "e2", title: "Deskovky" },
              },
              responsible: { ...person("p2", "Lukáš Černý"), role: "author", isAdmin: false },
              reports: [
                {
                  ...report("r9", "Jana Malá", "inappropriate"),
                  reported: { stars: 1, organizerStars: 1, comment: "Podvodník." },
                },
              ],
            },
          ]),
        ),
    })
    await show({ otevreny: "rating:ra1" })

    const [rating] = await screen.findAllByRole("listitem")
    expect(rating).toHaveTextContent("Hodnocení · Lukáš Černý")
    expect(rating).toHaveTextContent("Nahlášeno: akce ★ 1 · organizátor ★ 1 „Podvodník.“")
    expect(rating).toHaveTextContent("Teď: akce ★ 2 · organizátor ★ 1 „Upraveno.“")
    expect(within(rating!).getByRole("link", { name: "Profil autora" })).toHaveAttribute(
      "href",
      "/uzivatele/p2",
    )
  })

  it("nothing waiting says where reports come from", async () => {
    api.get.mockReturnValue({ json: () => Promise.resolve(queue([])) })
    await show()

    expect(await screen.findByText(/^Nic nečeká/)).toBeInTheDocument()
  })
})
