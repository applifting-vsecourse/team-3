import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import type { DirectorySearch } from "@/features/admin/lib/directory"

import { DirectoryView } from "./DirectoryView"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api, HTTPError: Error }))

const event = {
  id: "e1",
  title: "Zaručený výdělek",
  activity: "Běh",
  startsAt: "2026-12-06T08:00:00.000Z",
  locality: "Praha 7",
  approvedCount: 3,
  maxParticipants: 20,
  status: "published",
  cancelledAt: null,
  organizer: { id: "u1", name: "Marek Dvořák" },
  group: null,
  openReports: { count: 3, reasons: [{ reason: "spam", count: 2 }] },
  hidden: null,
}

const eventDetail = {
  ...event,
  address: "Stromovka, Praha 7",
  createdAt: "2026-11-30T10:00:00.000Z",
  cancelReason: null,
  organizerSince: "2026-10-12T10:00:00.000Z",
  organizerBlocked: false,
  organizerEvents: 3,
  organizerGroups: 1,
  organizerHidden: [],
  reports: [
    {
      reason: "spam",
      note: "Odkaz v popisu vede na investiční web.",
      createdAt: "2026-12-02T10:00:00.000Z",
      reporter: { id: "u2", name: "Jiří Kolář" },
    },
  ],
  history: [],
}

const page = (items: unknown[]) => ({
  items,
  total: items.length,
  page: 1,
  pageSize: 20,
  counts: { all: 540, published: 520, hidden: 2, cancelled: 14, reported: 4 },
})

const responses: Record<string, unknown> = {
  "admin/summary": { events: 540, groups: 30, users: 189 },
  "admin/events": page([event]),
  "admin/events/e1": eventDetail,
  localities: [
    { id: "l-praha", slug: "praha", name: "Praha", parentId: null, lat: 50.08, lng: 14.43 },
    {
      id: "l-praha-7",
      slug: "praha-7",
      name: "Praha 7",
      parentId: "l-praha",
      lat: 50.1,
      lng: 14.43,
    },
  ],
}

const show = (search: DirectorySearch) =>
  renderWithRouter(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <DirectoryView
        viewerId="admin"
        search={search}
        eventActions={() => <button type="button">Deaktivovat akci</button>}
        userActions={() => null}
      />
    </QueryClientProvider>,
  )

beforeEach(() => {
  api.get.mockReset().mockImplementation((path: string) => ({
    json: () => Promise.resolve(responses[path]),
  }))
})

describe("DirectoryView (#353)", () => {
  it("counts the lists in the switch and the filters in the chips", async () => {
    await show({ typ: "akce" })

    expect(await screen.findByRole("tab", { name: /Akce 540/ })).toHaveAttribute(
      "data-state",
      "active",
    )
    expect(screen.getByRole("tab", { name: /Lidé 189/ })).toBeInTheDocument()
    expect(await screen.findByRole("tab", { name: "Deaktivované · 2" })).toBeInTheDocument()
    expect(screen.getByRole("tab", { name: "Vše · 540" })).toHaveAttribute("data-state", "active")
  })

  it("the switch is tall enough for its items: the kit's h-9 hides behind a variant (#734)", async () => {
    await show({ typ: "akce" })

    const tablist = await screen.findByRole("tablist", { name: "Co hledáš" })
    expect(tablist).not.toHaveClass("group-data-[orientation=horizontal]/tabs:h-9")
    expect(tablist).toHaveClass(
      "group-data-[orientation=horizontal]/tabs:h-12",
      "sm:group-data-[orientation=horizontal]/tabs:h-11.5",
    )
    expect(await screen.findByRole("tab", { name: /Akce 540/ })).toHaveClass("h-10", "sm:h-9.5")
  })

  it("lists an event with why it needs attention, opening its panel", async () => {
    await show({ typ: "akce" })

    const row = await screen.findByRole("link", { name: /Zaručený výdělek/ })
    expect(row).toHaveTextContent("3 nahlášení: spam 2×")
    expect(row).toHaveTextContent("Zveřejněná")
    expect(row.getAttribute("href")).toContain("id=e1")
    expect(screen.getByText(/1–1 z 1/)).toBeInTheDocument()
  })

  it("asks the API for the chip and the page in the URL", async () => {
    await show({ typ: "akce", stav: "deaktivovane", strana: 2, q: "běh" })

    await screen.findByRole("tab", { name: /Akce/ })
    expect(api.get).toHaveBeenCalledWith("admin/events", {
      searchParams: { filter: "hidden", page: 2, q: "běh" },
    })
  })

  it("filters by the locality in the URL, a city with its districts (Figma S-02d)", async () => {
    await show({ typ: "akce", lokalita: "praha" })

    expect(await screen.findByRole("button", { name: /Praha/ })).toBeInTheDocument()
    expect(api.get).toHaveBeenCalledWith("admin/events", {
      searchParams: { filter: "all", page: 1, localityId: "l-praha" },
    })
  })

  it("offers the locality on a light chip while none is picked", async () => {
    await show({ typ: "akce" })

    expect(await screen.findByRole("button", { name: /Celé Česko/ })).toBeInTheDocument()
    expect(api.get).toHaveBeenCalledWith("admin/events", {
      searchParams: { filter: "all", page: 1 },
    })
  })

  it("shows the open row's panel with what people wrote and the intervention", async () => {
    await show({ typ: "akce", id: "e1" })

    const panel = await screen.findByRole("complementary", { name: "Detail" })
    expect(
      await within(panel).findByRole("heading", { name: "Zaručený výdělek" }),
    ).toBeInTheDocument()
    expect(within(panel).getByText("„Odkaz v popisu vede na investiční web.“")).toBeInTheDocument()
    expect(within(panel).getByRole("button", { name: "Deaktivovat akci" })).toBeInTheDocument()
    expect(within(panel).getByRole("link", { name: "Profil organizátora" })).toHaveAttribute(
      "href",
      "/uzivatele/u1",
    )
  })

  it("a published event's reports are decided in its panel, as in Nahlášení (#71, Figma S-02d)", async () => {
    await show({ typ: "akce", id: "e1" })

    const panel = await screen.findByRole("complementary", { name: "Detail" })
    const reports = (await within(panel).findByRole("heading", { name: "Nahlášení (1)" })).closest(
      "section",
    )!
    expect(reports).toHaveTextContent("Rozhodnutí vyřídí nahlášení")
    expect(within(reports).getByRole("button", { name: "Deaktivovat akci" })).toBeInTheDocument()
    expect(within(panel).queryByRole("heading", { name: "Zásah" })).toBeNull()
  })

  it("without reports the intervention has its own section", async () => {
    responses["admin/events/e1"] = { ...eventDetail, reports: [] }
    await show({ typ: "akce", id: "e1" })

    const panel = await screen.findByRole("complementary", { name: "Detail" })
    expect(await within(panel).findByRole("heading", { name: "Zásah" })).toBeInTheDocument()
    expect(panel).not.toHaveTextContent("Rozhodnutí vyřídí")
    responses["admin/events/e1"] = eventDetail
  })

  it("leaves out the organizer's profile when it is blocked: it isn't public (review #676)", async () => {
    responses["admin/events/e1"] = { ...eventDetail, organizerBlocked: true }
    await show({ typ: "akce", id: "e1" })

    const panel = await screen.findByRole("complementary", { name: "Detail" })
    expect(await within(panel).findByRole("link", { name: "Detail akce" })).toBeInTheDocument()
    expect(within(panel).queryByRole("link", { name: "Profil organizátora" })).toBeNull()
    expect(within(panel).getByText("Organizátor je zablokovaný.")).toBeInTheDocument()
    responses["admin/events/e1"] = eventDetail
  })

  it("asks to restore a blocked organizer's event only after unblocking (review #676)", async () => {
    responses["admin/events/e1"] = { ...eventDetail, status: "hidden", organizerBlocked: true }
    await show({ typ: "akce", id: "e1" })

    const panel = await screen.findByRole("complementary", { name: "Detail" })
    expect(
      await within(panel).findByText(
        /Akci obnov, až ho odblokuješ, jinak ji nebude mít kdo spravovat/,
      ),
    ).toBeInTheDocument()
    responses["admin/events/e1"] = eventDetail
  })

  it("says the order of the deactivated: the newest deactivation first (review #676)", async () => {
    await show({ typ: "akce", stav: "deaktivovane" })

    expect(
      await screen.findByText(/nahlášené nahoře, pak nejnovější deaktivace/),
    ).toBeInTheDocument()
  })

  it("goes back to the last page when the one in the URL is past the end (review #676)", async () => {
    responses["admin/events"] = { ...page([]), total: 21, page: 9 }
    const { router } = await show({ typ: "akce", strana: 9 })

    await waitFor(() => expect(router.state.location.search).toMatchObject({ strana: 2 }))
    expect(screen.queryByText("Žádná akce neodpovídá hledání a filtru.")).toBeNull()
    responses["admin/events"] = page([event])
  })

  it("says the API's reason when it refuses, with no retry: it isn't the connection (review #676)", async () => {
    api.get.mockImplementation((path: string) => ({
      json: () =>
        path === "admin/events"
          ? Promise.reject(
              Object.assign(new Error("Správa je jen pro dospělé."), {
                response: { status: 403 },
              }),
            )
          : Promise.resolve(responses[path]),
    }))
    await show({ typ: "akce" })

    expect(await screen.findByText("Správa je jen pro dospělé.")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Zkusit znovu" })).toBeNull()
  })

  it("says so when nothing matches", async () => {
    responses["admin/events"] = page([])
    await show({ typ: "akce", q: "nic" })

    expect(await screen.findByText("Žádná akce neodpovídá hledání a filtru.")).toBeInTheDocument()
    responses["admin/events"] = page([event])
  })
})
