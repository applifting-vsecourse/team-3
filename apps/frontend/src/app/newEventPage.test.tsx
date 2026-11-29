import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router"
import { render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { router } from "@/app/router"
import { authKeys } from "@/lib/auth-keys"

import { anEventDetail } from "@/features/events/test/anEvent"

vi.mock("@/features/auth/lib/auth-client", () => ({
  authClient: { getSession: vi.fn().mockResolvedValue({ data: null, error: null }) },
}))

const user = {
  id: "u1",
  email: "petra@example.com",
  name: "Petra Nováková",
  emailVerified: true,
  ageConfirmedAt: "2026-01-01T00:00:00.000Z",
}
const localities = [
  { id: "l-praha", slug: "praha", name: "Praha", parentId: null, lat: 50.08, lng: 14.44 },
  { id: "l-brno", slug: "brno", name: "Brno", parentId: null, lat: 49.2, lng: 16.61 },
]
const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } })

/**
 * /akce/nova for a signed-in user; the catalog has Praha and Brno. `api`: more answers by the
 * path's end, e.g. the event a copy is made of.
 */
async function renderNewEvent(
  defaultLocality: unknown = { locality: null, source: "none" },
  { url = "/akce/nova", api = {} }: { url?: string; api?: Record<string, unknown> } = {},
) {
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => {
      const href = input instanceof Request ? input.url : String(input)
      if (/\/localities(\?|$)/.test(href)) return Promise.resolve(json(localities))
      if (href.includes("geo/locality")) return Promise.resolve(json(defaultLocality))
      const path = new URL(href).pathname
      const answer = Object.entries(api).find(([end]) => path.endsWith(end))
      if (answer) return Promise.resolve(json(answer[1]))
      return Promise.resolve(json([]))
    }),
  )
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  queryClient.setQueryData(authKeys.session(), { user })
  const app = createRouter({
    ...router.options,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [url] }),
  })
  await app.load()
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={app} />
    </QueryClientProvider>,
  )
}

beforeEach(() =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })),
)
afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
})

// QA-16: the form started with no locality and its map in Praha, also for someone in Brno
describe("/akce/nova", () => {
  it("starts in the locality the lists show (picked on /akce), not empty", async () => {
    localStorage.setItem("hobbyhub.lokalita", "brno")
    await renderNewEvent()

    expect(await screen.findByRole("heading", { name: "Nová akce" })).toBeInTheDocument()
    // #417: a filled-in locality is a line with „Změnit“, not a field
    expect(await screen.findByRole("button", { name: "Změnit lokalitu Brno" })).toBeInTheDocument()
  })

  // review #496: a guess from the IP is often off and would stay with the event unnoticed
  it("a guess from the IP only centres the map: the locality stays to be filled", async () => {
    await renderNewEvent({ locality: localities[1], source: "ip" })

    expect(await screen.findByRole("heading", { name: "Nová akce" })).toBeInTheDocument()
    expect(
      await screen.findByText("Lokalita pro vyhledávání se doplní podle adresy."),
    ).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Změnit lokalitu/ })).not.toBeInTheDocument()
  })
})

// PO-11 (#534): „Zopakovat akci“ opens the form as a copy of the event, without its term
describe("/akce/nova?z= (Zopakovat akci)", () => {
  const copyOf = (event: ReturnType<typeof anEventDetail>) =>
    renderNewEvent(undefined, { url: "/akce/nova?z=e1", api: { "/events/e1": event } })

  it("starts as a copy of one's own event, with the term empty", async () => {
    await copyOf(anEventDetail({ canManage: true, locality: { ...localities[1]!, id: "l-brno" } }))

    expect(
      await screen.findByText("Kopie akce „Language exchange: CZ/EN/ES“. Vyber nový termín."),
    ).toBeInTheDocument()
    expect(screen.getByRole("textbox", { name: /Název akce/ })).toHaveValue(
      "Language exchange: CZ/EN/ES",
    )
    expect(screen.getByRole("textbox", { name: /Začátek/ })).toHaveValue("")
  })

  it("a group's event the viewer no longer runs becomes their own, and says so", async () => {
    const event = anEventDetail({
      canManage: true,
      group: { id: "g1", name: "Tandem Praha" },
      visibility: "members",
    })
    const group = {
      id: "g1",
      name: "Tandem Praha",
      type: "public",
      activity: event.activity,
      locality: event.locality,
      memberCount: 5,
      description: null,
      status: "active",
      admins: [],
      viewerMembership: { role: "member", status: "active" },
    }
    await renderNewEvent(undefined, {
      url: "/akce/nova?z=e1",
      api: { "/events/e1": event, "/groups/g1": group },
    })

    expect(
      await screen.findByText(/Skupinu Tandem Praha už nespravuješ, kopie bude tvoje vlastní akce/),
    ).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Nová akce" })).toBeInTheDocument()
  })

  it("copies only an event the viewer manages", async () => {
    await copyOf(anEventDetail({ canManage: false }))

    expect(
      await screen.findByText("Zkopírovat jde jen akci, kterou pořádáš. Formulář je prázdný."),
    ).toBeInTheDocument()
    expect(screen.getByRole("textbox", { name: /Název akce/ })).toHaveValue("")
  })
})
