import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router"
import { fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { router } from "@/app/router"
import { authKeys } from "@/lib/auth-keys"

// „Pořádá“ (QA-11): the user runs two groups
vi.mock("@/features/groups/hooks/useMyGroups", () => ({
  useMyGroups: () => ({
    sections: {
      running: [
        { id: "g1", name: "Florbal Letná" },
        { id: "g2", name: "Volejbal Stromovka" },
      ],
      pending: [],
      joined: [],
    },
  }),
}))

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
const adminGroup = (id: string, name: string) => ({
  id,
  name,
  type: "public",
  activity: {
    id: "a-florbal",
    slug: "florbal",
    name: "Florbal",
    category: { id: "c-sport", slug: "sport", name: "Sport", icon: "ball" },
  },
  locality: { id: "l-praha", slug: "praha", name: "Praha" },
  memberCount: 3,
  description: null,
  status: "active",
  admins: [{ id: "u1", name: "Petra Nováková" }],
  viewerMembership: { role: "admin", status: "active" },
})
const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } })

/** /akce/nova for a signed-in user; the catalog has Praha and Brno. */
async function renderNewEvent(defaultLocality: unknown = { locality: null, source: "none" }) {
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => {
      const href = input instanceof Request ? input.url : String(input)
      if (/\/localities(\?|$)/.test(href)) return Promise.resolve(json(localities))
      if (href.includes("geo/locality")) return Promise.resolve(json(defaultLocality))
      if (href.endsWith("/groups/g1")) {
        return Promise.resolve(json(adminGroup("g1", "Florbal Letná")))
      }
      if (href.endsWith("/groups/g2")) {
        return Promise.resolve(json(adminGroup("g2", "Volejbal Stromovka")))
      }
      return Promise.resolve(json([]))
    }),
  )
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  queryClient.setQueryData(authKeys.session(), { user })
  const app = createRouter({
    ...router.options,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: ["/akce/nova"] }),
  })
  await app.load()
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={app} />
    </QueryClientProvider>,
  )
  return app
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

// QA-11 (review #521): the parts are tested alone; this is the path that joins them
describe("„Pořádá“ switch", () => {
  const title = () => screen.findByRole("textbox", { name: "Název akce *" })

  it("carries what is typed to the group's form and on to another group's, read once", async () => {
    const app = await renderNewEvent()
    fireEvent.change(await title(), { target: { value: "Florbal na zkoušku" } })

    fireEvent.click(await screen.findByRole("link", { name: "Florbal Letná" }))
    expect(await screen.findByRole("heading", { name: "Nová akce skupiny" })).toBeInTheDocument()
    expect(await title()).toHaveValue("Florbal na zkoušku")
    expect(await screen.findByText(/Vyplněné údaje zůstaly/)).toBeInTheDocument()

    // the same route, another group: without key={groupId} the form would stay as it was and
    // not read the draft, without the carry it would open empty
    fireEvent.change(await title(), { target: { value: "Florbal pro skupinu" } })
    fireEvent.click(screen.getByRole("link", { name: "Volejbal Stromovka" }))
    expect(await screen.findByText("Pořádá ji skupina Volejbal Stromovka.")).toBeInTheDocument()
    expect(await title()).toHaveValue("Florbal pro skupinu")

    // read once: the draft was this form's, going back opens the previous form empty
    app.history.back()
    expect(await screen.findByText("Pořádá ji skupina Florbal Letná.")).toBeInTheDocument()
    expect(await title()).toHaveValue("")
  })
})
