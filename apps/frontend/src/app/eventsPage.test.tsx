import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router"
import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Map as LeafletMap, type LatLngBounds } from "leaflet"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { router } from "@/app/router"
import { authKeys } from "@/lib/auth-keys"

import { anEvent } from "@/features/events/test/anEvent"

vi.mock("@/features/auth/lib/auth-client", () => ({
  authClient: { getSession: vi.fn().mockResolvedValue({ data: null, error: null }) },
}))

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } })

/**
 * /akce on `url` for a visitor, or for `user` signed in; the event list holds `events`, or
 * `occupied` with an occupancy filter, the catalog `localities`.
 */
async function renderEvents(
  url: string,
  events: unknown[] = [],
  {
    occupied = [],
    localities = [],
    user = null,
    respond,
  }: {
    occupied?: unknown[]
    localities?: unknown[]
    user?: Record<string, unknown> | null
    /** The event list for a request's URL, in place of `events` and `occupied`. */
    respond?: (href: string) => unknown[]
  } = {},
) {
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => {
      const href = input instanceof Request ? input.url : String(input)
      if (/\/events(\?|$)/.test(href)) {
        if (respond) return Promise.resolve(json(respond(href)))
        return Promise.resolve(json(href.includes("capacity") ? occupied : events))
      }
      if (/\/localities(\?|$)/.test(href)) return Promise.resolve(json(localities))
      return Promise.resolve(json([]))
    }),
  )
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  queryClient.setQueryData(authKeys.session(), user ? { user } : null)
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

/** `isDesktop`: every media query matches; otherwise none does — the phone layout. */
function stubMatchMedia(isDesktop: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: isDesktop,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
}

beforeEach(() => stubMatchMedia(false))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

// #469: with nothing in the locality every tab said „0“, while the list and the landing page
// show the nearest events
describe("/akce: the quick picks' counts", () => {
  it("show what each tab holds", async () => {
    await renderEvents("/akce?lokalita=praha", [anEvent({ id: "e1" })], {
      localities: [{ id: "l1", slug: "praha", name: "Praha", parentId: null, lat: 50, lng: 14 }],
    })

    expect(await screen.findByRole("tab", { name: /^Všechny akce 1$/ })).toBeInTheDocument()
  })

  it("go without a count when no tab has an event, okolí included", async () => {
    await renderEvents("/akce?lokalita=praha", [], {
      localities: [{ id: "l1", slug: "praha", name: "Praha", parentId: null, lat: 50, lng: 14 }],
    })

    const all = await screen.findByRole("tab", { name: /^Všechny akce/ })
    await screen.findByText(/žádná nadcházející akce není|neodpovídá filtrům/)
    expect(all).toHaveAccessibleName("Všechny akce")
    expect(screen.getByRole("tab", { name: /^Tady chybíš/ })).toHaveAccessibleName("Tady chybíš")
  })
})

// QA-03: „Zobrazit všechny“ under the landing page's „Tady chybíš“ opens the pick itself, so the
// list leaves out what one organizes or goes to, as the section does; the bare filter „Chybí lidé“
// keeps them. The API decides (keepPicked, backend); here it answers as it would for a viewer
// with one event of their own, one joined and one open.
describe("/akce: the landing page's „Tady chybíš“ link", () => {
  const praha = { id: "l1", slug: "praha", name: "Praha", parentId: null, lat: 50, lng: 14 }
  const own = anEvent({ id: "own", title: "Moje akce" })
  const joined = anEvent({ id: "joined", title: "Akce, kam jdu" })
  const open = anEvent({ id: "open", title: "Volná akce" })
  const respond = (href: string) => {
    const url = new URL(href)
    if (url.searchParams.get("capacity") !== "missing") return []
    return url.searchParams.get("notJoined") === "true" ? [open] : [own, joined, open]
  }

  it("is the pick: its tab is on and one's own and joined events are not listed", async () => {
    await renderEvents("/akce?obsazenost=chybi&lokalita=praha&vyber=tady-chybis", [], {
      localities: [praha],
      respond,
    })

    const tab = await screen.findByRole("tab", { name: /^Tady chybíš/ })
    expect(tab).toHaveAttribute("aria-selected", "true")
    expect((await screen.findAllByRole("link", { name: "Volná akce" })).length).toBeGreaterThan(0)
    expect(screen.queryByRole("link", { name: "Moje akce" })).not.toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Akce, kam jdu" })).not.toBeInTheDocument()
  })

  it("the bare filter „Chybí lidé“ is no pick and lists them all", async () => {
    await renderEvents("/akce?obsazenost=chybi&lokalita=praha", [], {
      localities: [praha],
      respond,
    })

    expect((await screen.findAllByRole("link", { name: "Moje akce" })).length).toBeGreaterThan(0)
    expect(screen.getAllByRole("link", { name: "Akce, kam jdu" }).length).toBeGreaterThan(0)
    expect(screen.getByRole("tab", { name: /^Tady chybíš/ })).toHaveAttribute(
      "aria-selected",
      "false",
    )
  })
})

// #298: the list and the map are the quick picks' tab panel
describe("/akce: the tabs' panel", () => {
  it("is what the active tab points at, and not a Tab stop of its own", async () => {
    await renderEvents("/akce")

    const tab = await screen.findByRole("tab", { name: /Všechny akce/ })
    const panel = screen.getByRole("tabpanel", { name: /Všechny akce/ })
    expect(tab).toHaveAttribute("aria-controls", panel.id)
    // Radix makes it focusable; it has no ring, and its first control takes focus anyway
    expect(panel).toHaveAttribute("tabindex", "-1")
  })

  it("is named by the title when a hand-changed filter leaves no tab active", async () => {
    await renderEvents("/akce?obsazenost=chybi")

    await screen.findAllByRole("tab")
    const panel = screen.getByRole("tabpanel", { name: "Akce podle tvých filtrů" })
    expect(panel).not.toHaveAttribute("aria-labelledby")
  })
})

// #288 (merged #192): on a phone a card could not be opened after „Zrušit filtry“. The whole page
// at phone width, with the list sheet over the map.
describe("/akce on a phone: „Zrušit filtry“", () => {
  it("then a card opens its detail", async () => {
    // as the API sends it: dates as strings
    const event: unknown = JSON.parse(JSON.stringify(anEvent({ id: "cm-e1" })))
    const app = await renderEvents("/akce?lokalita=cele-cesko&obsazenost=chybi", [event])

    await userEvent.click(await screen.findByRole("button", { name: "Zrušit filtry" }))
    await userEvent.click(await screen.findByRole("link", { name: "Language exchange: CZ/EN/ES" }))

    expect(app.state.location.pathname).toBe("/akce/cm-e1")
  })
})

// #305: „Volná místa“ / „Chybí lidé“ became one toggle, „Jen s volným místem“. Links shared before
// it, and the landing page's „Zobrazit všechny“ under „Tady chybíš“ (?obsazenost=chybi), keep
// working: the same events, and the chip says which filter is on.
describe("/akce: old ?obsazenost= links", () => {
  it.each([
    ["volna", "free", "Jen s volným místem"],
    ["chybi", "missing", "Chybí lidé"],
  ])(
    "?obsazenost=%s asks for capacity=%s and shows it on the chip",
    async (value, capacity, chip) => {
      const event: unknown = JSON.parse(JSON.stringify(anEvent({ id: "cm-e1" })))
      await renderEvents(`/akce?lokalita=cele-cesko&obsazenost=${value}`, [], { occupied: [event] })

      expect(
        (await screen.findAllByRole("link", { name: "Language exchange: CZ/EN/ES" })).length,
      ).toBeGreaterThan(0)
      const urls = vi
        .mocked(fetch)
        .mock.calls.map(([input]) =>
          typeof input === "string" ? input : input instanceof Request ? input.url : input.href,
        )
      expect(urls.some((url) => url.includes(`capacity=${capacity}`))).toBe(true)
      expect(screen.getByRole("button", { name: chip })).toHaveAttribute("aria-pressed", "true")
    },
  )

  // review #331: the chip that goes would take the focus to the page's start
  it.each([
    ["Enter", "{Enter}"],
    ["Space", " "],
  ])(
    "?obsazenost=chybi: %s on „Chybí lidé“ clears it and focuses „Jen s volným místem“",
    async (_, key) => {
      const app = await renderEvents("/akce?lokalita=cele-cesko&obsazenost=chybi")

      const missing = await screen.findByRole("button", { name: "Chybí lidé" })
      act(() => missing.focus())
      await userEvent.keyboard(key)

      expect(app.state.location.search).not.toHaveProperty("obsazenost")
      expect(screen.queryByRole("button", { name: "Chybí lidé" })).not.toBeInTheDocument()
      const free = screen.getByRole("button", { name: "Jen s volným místem" })
      expect(free).toHaveFocus()
      expect(free).toHaveAttribute("aria-pressed", "false")
    },
  )

  // review #331: the URL holds one value; „Jen s volným místem“ replaces „chybi“
  it("?obsazenost=chybi: „Jen s volným místem“ on replaces it, „Chybí lidé“ goes", async () => {
    const app = await renderEvents("/akce?lokalita=cele-cesko&obsazenost=chybi")

    await userEvent.click(await screen.findByRole("button", { name: "Jen s volným místem" }))

    expect(app.state.location.search).toMatchObject({ obsazenost: "volna" })
    expect(screen.getByRole("button", { name: "Jen s volným místem" })).toHaveAttribute(
      "aria-pressed",
      "true",
    )
    expect(screen.queryByRole("button", { name: "Chybí lidé" })).not.toBeInTheDocument()
  })
})

// A quick pick lights up its chip („Chybí lidé“): without a filter of one's own there was no way
// out but the „Všechny akce“ tab. „Zrušit rychlý výběr“ goes there, the locality stays — and
// nothing the pick turned on by itself does: the tab adds okolí +10 km (review #326, #328).
describe("/akce: „Zrušit rychlý výběr“", () => {
  it.each([
    ["on a phone", false],
    ["on desktop", true],
  ])("%s leaves the pick for Všechny akce", async (_, isDesktop) => {
    stubMatchMedia(isDesktop)
    // no locality in the URL: the visitor's default, which isn't a filter of their own
    const app = await renderEvents("/akce")
    await userEvent.click(await screen.findByRole("tab", { name: /^Tady chybíš/ }))
    // its okolí applies, but stays out of the URL (#328)
    expect(app.state.location.search).toEqual({ vyber: "tady-chybis", obsazenost: "chybi" })

    // the count's (phone) and the bar's (desktop) – CSS shows one of them
    const buttons = await screen.findAllByRole("button", { name: "Zrušit rychlý výběr" })
    const button = buttons.find((b) => Boolean(b.closest("[data-peek-min]")) !== isDesktop)
    await userEvent.click(button!)

    expect(app.state.location.search).toEqual({})
    expect(screen.queryByRole("button", { name: /Zrušit (vše|filtry)/ })).not.toBeInTheDocument()
  })
})

// QA-01, QA-17: a tab says what it adds, so „Tady chybíš“ here and on the landing page read
// the same and „Od dobře hodnocených“ names its rule
describe("/akce: the pick's sentence under the band", () => {
  it("names what the active pick shows, and goes with it", async () => {
    stubMatchMedia(true)
    await renderEvents("/akce")
    await userEvent.click(await screen.findByRole("tab", { name: /^Tady chybíš/ }))
    expect(await screen.findByText(/Chybí jim lidi do minima\./)).toBeInTheDocument()

    await userEvent.click(screen.getByRole("tab", { name: /^Od dobře hodnocených/ }))
    expect(
      await screen.findByText(/s průměrem aspoň 4,5 z nejméně 3 hodnocení\./),
    ).toBeInTheDocument()

    await userEvent.click(screen.getByRole("tab", { name: /^Všechny akce/ }))
    expect(screen.queryByText(/Chybí jim lidi|z nejméně 3 hodnocení/)).not.toBeInTheDocument()
  })

  // PO-04 (#532): each card of the pick says whose rating put it there
  it("„Od dobře hodnocených“: the cards carry the organizer's rating and its count", async () => {
    stubMatchMedia(true)
    await renderEvents("/akce?vyber=od-hodnocenych", [
      anEvent({ id: "e1", title: "Deskovky", organizerRating: { average: 4.6, count: 12 } }),
    ])

    expect(
      (await screen.findAllByText("Organizátor · ★ 4,6 (12 hodnocení)")).length,
    ).toBeGreaterThan(0)
    expect(screen.getByText(/Na kartě je vidět průměr i počet hodnocení\./)).toBeInTheDocument()
  })
})

// QA-14: „Tady chybíš“ and „Kousek od tebe“ reach +10 km past the locality; the line said only
// „v lokalitě X“
describe("/akce: the band's line names the range the list covers", () => {
  const praha = { id: "l1", slug: "praha", name: "Praha", parentId: null, lat: 50, lng: 14 }

  it.each([
    ["/akce?lokalita=praha", "Nadcházející akce v lokalitě Praha."],
    [
      "/akce?lokalita=praha&vyber=tady-chybis",
      "Nadcházející akce v lokalitě Praha a okolí do 10 km.",
    ],
    [
      "/akce?lokalita=praha&vyber=kousek-od-tebe",
      "Nadcházející akce v lokalitě Praha a okolí do 10 km.",
    ],
    ["/akce?lokalita=praha&okoli=%2250%22", "Nadcházející akce v lokalitě Praha a okolí do 50 km."],
    // QA-A155: the order the cards are really in
    ["/akce?lokalita=praha&termin=probehle", "Proběhlé akce v lokalitě Praha, od nejnovější."],
    [
      "/akce?lokalita=praha&okoli=%2210%22&termin=probehle",
      "Proběhlé akce v lokalitě Praha a okolí do 10 km, nejbližší první.",
    ],
  ])("%s: „%s“", async (url, line) => {
    stubMatchMedia(true)
    await renderEvents(url, [], { localities: [praha] })

    expect(
      await screen.findByText((_, element) =>
        element?.tagName === "P" ? element.textContent?.startsWith(line) === true : false,
      ),
    ).toBeInTheDocument()
  })
})

// #328: the okolí a pick turns on applies (the chip says so) but stays out of the URL, so the
// URL tells it from one set by hand — +10 km included — which stays after the pick.
describe("/akce: the okolí of „Tady chybíš“ (#328)", () => {
  const praha8 = {
    id: "l-p8",
    slug: "praha-8",
    name: "Praha 8",
    parentId: null,
    lat: 50.1,
    lng: 14.5,
  }
  const eventsUrls = () =>
    vi
      .mocked(fetch)
      .mock.calls.map(([input]) => (input instanceof Request ? input.url : String(input)))
      .filter((href) => /\/events(\?|$)/.test(href))

  it.each([
    ["on a phone", false],
    ["on desktop", true],
  ])("%s the chip shows the pick's okolí, which leaves with it", async (_, isDesktop) => {
    stubMatchMedia(isDesktop)
    const app = await renderEvents("/akce?lokalita=praha-8", [], { localities: [praha8] })
    await userEvent.click(await screen.findByRole("tab", { name: /^Tady chybíš/ }))

    expect(app.state.location.search).not.toHaveProperty("okoli")
    expect(
      await screen.findByRole("button", { name: "Lokalita: Praha 8 · +10 km" }),
    ).toBeInTheDocument()
    expect(eventsUrls().some((href) => href.includes("radiusKm=10"))).toBe(true)

    await userEvent.click(screen.getByRole("tab", { name: /^Všechny akce/ }))
    expect(app.state.location.search).toEqual({ lokalita: "praha-8" })
    expect(await screen.findByRole("button", { name: "Lokalita: Praha 8" })).toBeInTheDocument()
  })

  it("an okolí of +10 km set by hand stays after the pick", async () => {
    // the app writes okolí as a string, „"10"“
    const app = await renderEvents("/akce?lokalita=praha-8&okoli=%2210%22", [], {
      localities: [praha8],
    })
    await userEvent.click(await screen.findByRole("tab", { name: /^Tady chybíš/ }))
    await userEvent.click(screen.getByRole("tab", { name: /^Všechny akce/ }))

    expect(app.state.location.search).toEqual({ lokalita: "praha-8", okoli: "10" })
    expect(
      await screen.findByRole("button", { name: "Lokalita: Praha 8 · +10 km" }),
    ).toBeInTheDocument()
  })
})

// #288: on a phone the search and the chips float over the map's top, and „Hledat v této oblasti“
// must come under them, never beneath — the page passes the bar's measured height to the map.
describe("/akce: „Hledat v této oblasti“ after the map is moved", () => {
  // Leaflet can't remove an init hook, so one hook for the file, and its list emptied per test
  const maps: LeafletMap[] = []
  beforeAll(() => {
    LeafletMap.addInitHook(function (this: LeafletMap) {
      maps.push(this)
    })
  })
  beforeEach(() => {
    maps.length = 0
  })

  const OVERLAY_HEIGHT = 108

  /** /akce with every element `OVERLAY_HEIGHT` tall; returns the page's Leaflet map. */
  async function renderAndMoveMap() {
    // jsdom has no layout: the measured bar (and anything else) is this tall
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(OVERLAY_HEIGHT)
    await renderEvents("/akce")
    await screen.findByRole("region", { name: "Mapa akcí" })
    const map = maps.at(-1)
    if (!map) throw new Error("the page has no map")

    // the user drags the map: a pointer goes down on it, the map moves
    map.getContainer().dispatchEvent(new Event("pointerdown"))
    act(() => {
      map.fire("movestart")
      map.fire("moveend")
    })
    map.getContainer().dispatchEvent(new Event("pointerup"))
    return screen.findByRole("button", { name: "Hledat v této oblasti" })
  }

  it("on a phone, sits under the bar floating over the map", async () => {
    const button = await renderAndMoveMap()

    expect(button).toHaveStyle({ top: `${OVERLAY_HEIGHT}px` })
  })

  it("on desktop, where nothing floats over the map, sits at its top", async () => {
    stubMatchMedia(true)

    const button = await renderAndMoveMap()

    expect(button.style.top).toBe("")
  })
})

// QA-A280: the map fits to the search. While a changed filter loads, the list keeps the previous
// events on screen; the map fitted to those under the new key and stayed on Praha 8 with Brno
// in the list.
describe("/akce: the map after a filter change", () => {
  const praha8 = {
    id: "l-p8",
    slug: "praha-8",
    name: "Praha 8",
    parentId: null,
    lat: 50.1,
    lng: 14.45,
  }
  const brno = { id: "l-brno", slug: "brno", name: "Brno", parentId: null, lat: 49.19, lng: 16.6 }

  it("fits to the new locality's events once they are there", async () => {
    const fitBounds = vi.spyOn(LeafletMap.prototype, "fitBounds")
    const app = await renderEvents("/akce?lokalita=praha-8", [], {
      localities: [praha8, brno],
      // the list per locality; the nearest under it (asked by a point) add nothing
      respond: (href) => {
        const localityId = new URL(href).searchParams.get("localityId")
        if (localityId === praha8.id) {
          return [anEvent({ id: "p1", title: "Deskovky v Karlíně", lat: 50.1, lng: 14.45 })]
        }
        if (localityId === brno.id) {
          return [anEvent({ id: "b1", title: "Běh v Lužánkách", lat: 49.21, lng: 16.6 })]
        }
        return []
      },
    })
    expect(
      (await screen.findAllByRole("link", { name: "Deskovky v Karlíně" })).length,
    ).toBeGreaterThan(0)

    await act(() => app.navigate({ href: "/akce?lokalita=brno" }))

    expect(
      (await screen.findAllByRole("link", { name: "Běh v Lužánkách" })).length,
    ).toBeGreaterThan(0)
    await waitFor(() => {
      const lastFit = fitBounds.mock.calls.at(-1)?.[0] as LatLngBounds
      expect(lastFit.contains([49.21, 16.6])).toBe(true)
      expect(lastFit.contains([50.1, 14.45])).toBe(false)
    })
  })
})

// PO 26. 11. (#420): a signed-in user founds an event from the list's band
describe("/akce: „Založit akci“ in the band", () => {
  // the band itself, wherever the title sits inside it (review #421)
  const bandRow = async () => {
    const band = (await screen.findByRole("heading", { level: 1 })).closest("[data-page-band]")
    expect(band).not.toBeNull()
    return band as HTMLElement
  }

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("a signed-in user has it, leading to the form", async () => {
    await renderEvents("/akce", [], {
      user: {
        id: "u1",
        email: "petra@example.com",
        name: "Petra Nováková",
        nickname: "Petra Nováková",
        emailVerified: true,
        ageConfirmedAt: "2026-01-01T00:00:00.000Z",
      },
    })

    expect(within(await bandRow()).getByRole("link", { name: "Založit akci" })).toHaveAttribute(
      "href",
      "/akce/nova",
    )
  })

  it("a visitor doesn't", async () => {
    await renderEvents("/akce")

    expect(within(await bandRow()).queryByRole("link", { name: "Založit akci" })).toBeNull()
  })
})
