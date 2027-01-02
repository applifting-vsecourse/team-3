import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { router } from "@/app/router"
import { authKeys } from "@/lib/auth-keys"

import { eventKeys } from "@/features/events/api/eventsQueryOptions"
import { aMyEvent } from "@/features/events/test/anEvent"
import { groupKeys } from "@/features/groups/api/groupsQueryOptions"

vi.mock("@/features/auth/lib/auth-client", () => ({
  authClient: { getSession: vi.fn().mockResolvedValue({ data: null, error: null }) },
}))

const user = {
  id: "u1",
  email: "petra@example.com",
  name: "Petra Nováková",
  nickname: "Petra Nováková",
  emailVerified: true,
  ageConfirmedAt: "2026-01-01T00:00:00.000Z",
}
const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } })

type Answers = {
  attending?: unknown[]
  organizing?: unknown[] | Promise<unknown[]>
  groups?: unknown[] | "error"
  saved?: unknown[]
}

/** Moje on `url` for a signed-in user, the API answering the events and the groups. */
async function renderMy(url: string, answers: Answers, seed?: (client: QueryClient) => void) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const href = input instanceof Request ? input.url : String(input)
      if (href.includes("me/events") && href.includes("tab=attending")) {
        return json(answers.attending ?? [])
      }
      if (href.includes("me/events") && href.includes("tab=organizing")) {
        return json((await answers.organizing) ?? [])
      }
      if (href.includes("me/events") && href.includes("tab=saved")) {
        return json(answers.saved ?? [])
      }
      if (href.includes("me/groups")) {
        return answers.groups === "error"
          ? new Response("{}", { status: 500, headers: { "content-type": "application/json" } })
          : json(answers.groups ?? [])
      }
      return json([])
    }),
  )
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  queryClient.setQueryData(authKeys.session(), { user })
  seed?.(queryClient)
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
  return app
}

const going = aMyEvent({ id: "a1", title: "Florbal" })
const withRequests = aMyEvent({ id: "o1", title: "Deskovky", pendingRequests: 2 })
const noRequests = aMyEvent({ id: "o2", title: "Volejbal", pendingRequests: 0 })

const tab = (name: RegExp) => screen.findByRole("tab", { name })

// the toaster in the root follows the system scheme; jsdom has no matchMedia
const stubMatchMedia = () =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))

beforeEach(stubMatchMedia)
afterEach(() => vi.unstubAllGlobals())

describe("Moje › Akce: the chip it opens on (#188, #304)", () => {
  it("Pořádám with „Vyžaduje pozornost“ when requests wait — and no Přihlášen before it", async () => {
    let answerOrganizing!: (events: unknown[]) => void
    await renderMy("/moje/akce", {
      attending: [going],
      organizing: new Promise((resolve) => (answerOrganizing = resolve)),
    })

    // Přihlášen is in, Pořádám not yet: no chip is chosen, the cards are placeholders
    expect(await tab(/Přihlášen · 1/)).toHaveAttribute("aria-selected", "false")
    expect(screen.getByRole("tab", { name: /Pořádám/ })).toHaveAttribute("aria-selected", "false")
    expect(screen.getByLabelText("Načítám akce")).toBeInTheDocument()

    answerOrganizing([withRequests, noRequests])

    expect(await tab(/Pořádám · 2/)).toHaveAttribute("aria-selected", "true")
    expect(await screen.findByRole("region", { name: "Vyžaduje pozornost" })).toHaveTextContent(
      "Deskovky, 2 žádosti čekají",
    )
    expect(screen.queryByText("Florbal")).not.toBeInTheDocument()
  })

  it("Pořádám for someone who runs events and goes to none", async () => {
    await renderMy("/moje/akce", { attending: [], organizing: [noRequests] })

    expect(await tab(/Pořádám · 1/)).toHaveAttribute("aria-selected", "true")
    expect(await screen.findByRole("link", { name: "Volejbal" })).toBeInTheDocument()
  })

  it("Přihlášen for an organizer without requests who goes somewhere too", async () => {
    await renderMy("/moje/akce", { attending: [going], organizing: [noRequests] })

    expect(await tab(/Přihlášen · 1/)).toHaveAttribute("aria-selected", "true")
    expect(await screen.findByRole("link", { name: "Florbal" })).toBeInTheDocument()
  })

  it("Přihlášen for someone who runs nothing", async () => {
    await renderMy("/moje/akce", { attending: [going], organizing: [] })

    expect(await tab(/Přihlášen · 1/)).toHaveAttribute("aria-selected", "true")
  })

  it("an explicit ?tab=prihlasen stays, even with requests waiting", async () => {
    const app = await renderMy("/moje/akce?tab=prihlasen", {
      attending: [going],
      organizing: [withRequests],
    })

    expect(await tab(/Přihlášen · 1/)).toHaveAttribute("aria-selected", "true")
    expect(await screen.findByRole("link", { name: "Florbal" })).toBeInTheDocument()
    expect(app.state.location.search).toEqual({ tab: "prihlasen" })
  })

  it("the tab the user picks goes to the URL, Přihlášen too, and stays", async () => {
    const userEvents = userEvent.setup()
    const app = await renderMy("/moje/akce", {
      attending: [going],
      organizing: [withRequests],
    })
    await userEvents.click(await tab(/Přihlášen · 1/))

    expect(screen.getByRole("tab", { name: /Přihlášen/ })).toHaveAttribute("aria-selected", "true")
    expect(app.state.location.search).toEqual({ tab: "prihlasen" })

    await userEvents.click(screen.getByRole("tab", { name: /Pořádám/ }))
    expect(app.state.location.search).toEqual({ tab: "poradam" })
  })
})

const deskovky = {
  id: "g-deskovky",
  name: "Deskovky Vinohrady",
  type: "closed",
  activity: {
    id: "a",
    slug: "deskove-hry",
    name: "Deskové hry",
    category: { id: "c", slug: "hry", name: "Hry", icon: "dice" },
  },
  locality: { id: "l", slug: "praha-2", name: "Praha 2" },
  memberCount: 5,
  membership: { role: "member", status: "pending" },
  pendingRequests: null,
}
const volejbal = {
  ...deskovky,
  id: "g-volejbal",
  name: "Volejbal Praha 7 – po práci",
  type: "public",
  membership: { role: "admin", status: "active" },
  pendingRequests: 1,
}

// PO 26. 11.: „Vždy je pod slovem Moje nějaký vysvětlující text. Pod Moje nic není.“
describe("Moje › Akce › Proběhlé: the band's line", () => {
  it("says what the tab holds and until when to rate", async () => {
    await renderMy("/moje/akce?tab=probehle", { attending: [], organizing: [] })

    expect(
      await screen.findByText("Akce, které už proběhly. Hodnotit můžeš do 14 dnů od konce."),
    ).toBeInTheDocument()
  })
})

// standup 1. 12. (#596): the nearest event has a section of its own, not the band's line
describe("Moje › Akce › Přihlášen: the band's line", () => {
  it("says what the tab holds, without the nearest event", async () => {
    // still ahead, or the old line would have left it out anyway
    const nextWeek = aMyEvent({
      id: "a2",
      title: "Florbal",
      startsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    })
    await renderMy("/moje/akce?tab=prihlasen", { attending: [nextWeek], organizing: [] })

    // the events are in: before them the line has no event to name either way
    expect(await screen.findByRole("link", { name: "Florbal" })).toBeInTheDocument()
    expect(
      screen.getByText("Akce, kam jdeš, kde čekáš na schválení nebo na místo."),
    ).toBeInTheDocument()
    expect(screen.queryByText(/Nejbližší:/)).not.toBeInTheDocument()
  })
})

describe("Moje › Akce › Pořádám: „Vyžaduje pozornost“ (PO-12, #536)", () => {
  it("the events' requests to the detail's requests, the groups' to the group's management", async () => {
    await renderMy("/moje/akce?tab=poradam", {
      organizing: [withRequests, noRequests],
      groups: [deskovky, volejbal],
    })

    const block = await screen.findByRole("region", { name: "Vyžaduje pozornost" })
    expect(within(block).getByRole("link", { name: /^Deskovky/ })).toHaveAttribute(
      "href",
      "/akce/o1#zadosti",
    )
    expect(
      within(block).getByRole("link", {
        name: "Volejbal Praha 7 – po práci, 1 žádost o členství čeká",
      }),
    ).toHaveAttribute("href", "/skupiny/g-volejbal/sprava")
  })

  it("the events' rows stay when the groups fail to load", async () => {
    await renderMy("/moje/akce?tab=poradam", { organizing: [withRequests], groups: "error" })

    const block = await screen.findByRole("region", { name: "Vyžaduje pozornost" })
    expect(within(block).getAllByRole("link")).toHaveLength(1)
  })

  it("no block when nothing needs the organizer", async () => {
    await renderMy("/moje/akce?tab=poradam", { organizing: [noRequests], groups: [deskovky] })

    expect(await screen.findByRole("link", { name: "Volejbal" })).toBeInTheDocument()
    expect(screen.queryByRole("region", { name: "Vyžaduje pozornost" })).not.toBeInTheDocument()
  })
})

// PO-07, #546: what I saved for later, beside Přihlášen, Pořádám and Proběhlé
describe("Moje › Akce › Uložené", () => {
  // still ahead, so it sits under „Uložené“, not „Proběhlé a zrušené“ (#80)
  const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)

  it("the chip counts the saved events and its tab lists them under its line", async () => {
    await renderMy("/moje/akce?tab=ulozene", {
      attending: [],
      organizing: [],
      saved: [aMyEvent({ id: "s1", title: "Lezení na Smíchově", startsAt: nextWeek })],
    })

    expect(await tab(/^Uložené · 1$/)).toHaveAttribute("aria-selected", "true")
    expect(
      screen.getByText("Akce uložené na později, od nejbližší. Místo tím nezabíráš."),
    ).toBeInTheDocument()
    expect(await screen.findByRole("link", { name: "Lezení na Smíchově" })).toHaveAttribute(
      "href",
      "/akce/s1",
    )
  })

  it("is never the chip Moje opens on by itself", async () => {
    await renderMy("/moje/akce", {
      attending: [going],
      organizing: [],
      saved: [aMyEvent({ id: "s1", startsAt: nextWeek })],
    })

    expect(await tab(/^Přihlášen · 1$/)).toHaveAttribute("aria-selected", "true")
    expect(await tab(/^Uložené · 1$/)).toHaveAttribute("aria-selected", "false")
  })
})

describe("Moje: Akce and Skupiny (#304)", () => {
  // a count on the band (Přihlášen ∪ Pořádám) matched no chip; the chips count what they list
  it("the band has both tabs without a count; the chips under it carry the counts", async () => {
    await renderMy("/moje/akce", {
      attending: [going, noRequests],
      organizing: [noRequests],
      groups: [deskovky, { ...volejbal, pendingRequests: 0 }],
    })

    expect(await screen.findByRole("heading", { level: 1, name: "Moje akce" })).toBeInTheDocument()
    expect(await tab(/^Akce$/)).toHaveAttribute("aria-selected", "true")
    expect(await tab(/^Skupiny$/)).toHaveAttribute("aria-selected", "false")
    expect(await tab(/^Přihlášen · 2$/)).toBeInTheDocument()
    // beside the title and, for a phone, floating outside the band, whose tokens would make it lime
    const create = screen.getAllByRole("link", { name: "Založit akci" })
    expect(
      create.map((link) => [link.getAttribute("href"), link.closest("[data-page-band]") !== null]),
    ).toEqual([
      ["/akce/nova", true],
      ["/akce/nova", false],
    ])
  })

  it("the tab Skupiny adds up the requests in all the groups I run, on both tabs", async () => {
    await renderMy("/moje/akce", {
      groups: [deskovky, volejbal, { ...volejbal, id: "g-beh", pendingRequests: 4 }],
    })

    const skupiny = await tab(/^Skupiny 5 žádostí čeká$/)
    await userEvent.click(skupiny)
    expect(await tab(/^Skupiny 5 žádostí čeká$/)).toHaveAttribute("aria-selected", "true")
  })

  it("the heading names the section: Moje akce, Moje skupiny (#596)", async () => {
    await renderMy("/moje/skupiny", { attending: [], organizing: [], groups: [deskovky] })

    expect(
      await screen.findByRole("heading", { level: 1, name: "Moje skupiny" }),
    ).toBeInTheDocument()
  })

  it("Skupiny opens on Spravuju while requests wait there, with „Založit skupinu“", async () => {
    const app = await renderMy("/moje/akce", { groups: [deskovky, volejbal] })
    await userEvent.click(await tab(/^Skupiny/))

    expect(app.state.location.pathname).toBe("/moje/skupiny")
    expect(await tab(/Spravuju · 1/)).toHaveAttribute("aria-selected", "true")
    expect(
      within(screen.getByRole("region", { name: "Vyžaduje pozornost" })).getByRole("link", {
        name: /1 žádost o členství čeká/,
      }),
    ).toBeInTheDocument()
    for (const link of screen.getAllByRole("link", { name: "Založit skupinu" })) {
      expect(link).toHaveAttribute("href", "/skupiny/nova")
    }
  })

  it("Jsem členem shows my request with the badge of an event's request", async () => {
    const app = await renderMy("/moje/skupiny", { groups: [deskovky] })

    expect(await tab(/Jsem členem · 1/)).toHaveAttribute("aria-selected", "true")
    const pending = await screen.findByRole("region", { name: "Čeká na schválení (1)" })
    expect(pending).toHaveTextContent("Deskovky Vinohrady")
    expect(pending).toHaveTextContent("Čeká na schválení")

    await userEvent.click(screen.getByRole("tab", { name: /Spravuju/ }))
    expect(app.state.location.search).toEqual({ tab: "spravuju" })
  })
})

describe("Moje › Skupiny when the groups fail to load (review #318)", () => {
  it("says so with „Zkusit znovu“ instead of an endless skeleton", async () => {
    await renderMy("/moje/skupiny", { groups: "error" })

    expect(await screen.findByText("Skupiny se nepodařilo načíst")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Zkusit znovu" })).toBeInTheDocument()
    expect(screen.getByRole("tab", { name: /Jsem členem/ })).toHaveAttribute(
      "aria-selected",
      "true",
    )
  })
})

describe("Moje: the old addresses lead there (#304)", () => {
  it("/moje-akce, with the tab it asked for", async () => {
    const app = await renderMy("/moje-akce?tab=poradam", {})

    expect(app.state.location.pathname).toBe("/moje/akce")
    expect(app.state.location.search).toEqual({ tab: "poradam" })
  })

  it("/moje (the navigation's „Moje“) opens on Akce", async () => {
    const app = await renderMy("/moje", {})

    expect(app.state.location.pathname).toBe("/moje/akce")
  })

  it("/moje opens on Pořádám for a request that came since the last visit", async () => {
    await renderMy("/moje", { attending: [going], organizing: [withRequests] }, (client) => {
      // both lists remembered from a visit an hour ago, without the request
      const updatedAt = Date.now() - 60 * 60 * 1000
      client.setQueryData(eventKeys.mine("attending", user.id), [going], { updatedAt })
      client.setQueryData(eventKeys.mine("organizing", user.id), [noRequests], { updatedAt })
    })

    await waitFor(async () =>
      expect(await tab(/^Pořádám/)).toHaveAttribute("aria-selected", "true"),
    )
  })

  it("the number on Skupiny goes once the last request is decided", async () => {
    const answers: Answers = { groups: [volejbal] }
    let client: QueryClient | undefined
    await renderMy("/moje/akce", answers, (queryClient) => {
      client = queryClient
    })
    expect(await tab(/^Skupiny 1 žádost čeká$/)).toBeInTheDocument()

    answers.groups = [{ ...volejbal, pendingRequests: 0 }]
    await client?.invalidateQueries({ queryKey: groupKeys.lists() })

    expect(await tab(/^Skupiny$/)).toBeInTheDocument()
  })

  it("/moje opens on Akce even when only requests to join my groups wait, and says so on Skupiny", async () => {
    const app = await renderMy("/moje", { organizing: [noRequests], groups: [volejbal] })

    expect(app.state.location.pathname).toBe("/moje/akce")
    expect(await tab(/^Skupiny 1 žádost čeká$/)).toHaveAttribute("aria-selected", "false")
  })

  it("/skupiny?tab=moje is Moje › Skupiny; /skupiny itself has no tabs", async () => {
    const app = await renderMy("/skupiny?tab=moje", {})

    expect(app.state.location.pathname).toBe("/moje/skupiny")
    await app.navigate({ to: "/skupiny" })
    expect(await screen.findByRole("heading", { level: 1, name: "Skupiny" })).toBeInTheDocument()
    expect(screen.queryByRole("tab", { name: /Všechny/ })).not.toBeInTheDocument()
  })
})
