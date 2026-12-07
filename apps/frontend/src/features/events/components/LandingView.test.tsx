import { useState, type ComponentProps } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { LocalityState } from "@/hooks/useLocality"
import { api } from "@/lib/api-client"
import type * as ApiClient from "@/lib/api-client"
import { renderWithRouter } from "@/test/renderWithRouter"

import type { PublicEvent } from "@/features/events/api/eventSchemas"
import { homeKeys } from "@/features/events/api/homeQueryOptions"
import { LandingView, pageLocalitySlug } from "@/features/events/components/LandingView"
import { anEvent } from "@/features/events/test/anEvent"

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClient>()),
  api: { get: vi.fn() },
}))
const get = vi.mocked(api.get)

// what the API sends: dates as ISO strings
const asJson = (body: unknown) =>
  ({ json: () => Promise.resolve(JSON.parse(JSON.stringify(body))) }) as never

const localities = [
  { id: "l-praha", slug: "praha", name: "Praha", parentId: null, lat: 50.08, lng: 14.44 },
  {
    id: "l-praha-3",
    slug: "praha-3",
    name: "Praha 3",
    parentId: "l-praha",
    lat: 50.08,
    lng: 14.46,
  },
]

const events = (prefix: string, count = 3): PublicEvent[] =>
  Array.from({ length: count }, (_, i) =>
    // ids without diacritics, as the API's
    anEvent({
      id: `${prefix.normalize("NFD").replace(/[\u0300-\u036f]/g, "")}${i + 1}`,
      title: `${prefix} ${i + 1}`,
    }),
  )

const highlight = anEvent({
  id: "h1",
  title: "Volejbal na Pankráci",
  // Thursday, four days after the test's „now“
  startsAt: new Date("2026-11-12T17:00:00.000Z"),
  approvedCount: 5,
  minParticipants: 6,
  maxParticipants: 10,
  missingToMin: 1,
  freeSpots: 5,
})

const group = {
  id: "g1",
  name: "Florbal Podvinný mlýn",
  type: "public",
  activity: {
    id: "a-florbal",
    slug: "florbal",
    name: "Florbal",
    category: { id: "c-tym", slug: "tymove-sporty", name: "Týmové sporty", icon: "ball" },
  },
  locality: { id: "l-praha-9", slug: "praha-9", name: "Praha 9" },
  memberCount: 8,
}

type Section = { key: string; events?: PublicEvent[]; groups?: unknown[]; isRandom?: boolean }
type HomeBody = {
  locality: unknown
  sections: Section[]
  isWidened?: boolean
  hasLocalityEvents?: boolean
}

const visitorHome: HomeBody = {
  locality: null,
  sections: [
    { key: "highlight", events: [highlight] },
    { key: "missing", events: events("Chybí") },
    { key: "popular", events: events("Zájem") },
    { key: "wellRated", events: events("Hodnocené", 2) },
    { key: "groups", groups: [group] },
  ],
}

const signedInHome: HomeBody = {
  locality: { id: "l-praha-3", slug: "praha-3", name: "Praha 3", source: "profile" },
  sections: [
    { key: "highlight", events: [highlight] },
    { key: "missing", events: events("Chybí") },
    { key: "interests", events: events("Zájmy", 2) },
    { key: "nearby", events: events("Blízko", 1) },
  ],
}

let home: HomeBody | Error

const mockApi = () =>
  get.mockImplementation(((path: string) => {
    if (path === "localities") return asJson(localities)
    if (path === "home") {
      const answer = home
      if (answer instanceof Error) return { json: () => Promise.reject(answer) } as never
      return asJson(answer)
    }
    throw new Error(`unexpected GET ${path}`)
  }) as never)

type RenderOptions = {
  session?: "visitor" | "signedIn" | "loading"
  localitySlug?: string
  localityControl?: ComponentProps<typeof LandingView>["localityControl"]
}

let queryClient: QueryClient

const renderLanding = ({
  session = "visitor",
  localitySlug,
  localityControl,
}: RenderOptions = {}) => {
  const isSignedIn = session === "loading" ? undefined : session === "signedIn"
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: 0 } } })
  return renderWithRouter(
    <QueryClientProvider client={queryClient}>
      <LandingView
        isSignedIn={isSignedIn}
        viewerId={isSignedIn ? "u-jakub" : null}
        localitySlug={localitySlug}
        localityControl={localityControl}
        renderGroups={(groups) => <p>{groups.length} skupin z API</p>}
        partnersSection={<p>Parťáci z partners</p>}
        nextEventsSection={<p>Nejbližší z events</p>}
        // Sunday 8. 11. 2026, so „Tento víkend“ is just today
        now={new Date("2026-11-08T10:00:00.000Z")}
      />
    </QueryClientProvider>,
  )
}

const homeRequests = () => get.mock.calls.filter(([path]) => path === "home")

describe("LandingView", () => {
  beforeEach(() => {
    get.mockReset()
    home = visitorHome
    mockApi()
  })

  describe("signed out (Figma A-01, A-01d)", () => {
    it("welcomes a visitor and offers to sign up", async () => {
      await renderLanding()

      expect(
        screen.getByRole("heading", { level: 1, name: "Někde chybí jeden do party. Třeba ty." }),
      ).toBeInTheDocument()
      expect(screen.getByRole("link", { name: "Zaregistrovat se" })).toHaveAttribute(
        "href",
        "/signup",
      )
    })

    it("shows the sections the API sent, in its order, with „Jak to funguje“ after „Tady chybíš“", async () => {
      await renderLanding()

      await screen.findByRole("heading", { name: "Tady chybíš" })
      const headings = screen
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent)
      expect(headings).toEqual([
        "Volejbal na Pankráci",
        "Tady chybíš",
        "Jak to funguje",
        "O tyhle akce je zájem",
        "Od dobře hodnocených organizátorů",
      ])
    })

    // PO-04 (#532): the same pick looks the same here and on /akce (DESIGN.md › Quick picks)
    it("„Od dobře hodnocených“ cards carry the rating that chose them", async () => {
      home = {
        ...visitorHome,
        sections: [
          {
            key: "wellRated",
            events: [
              anEvent({
                id: "r1",
                title: "Deskovky",
                organizerRating: { average: 4.6, count: 12 },
              }),
            ],
          },
        ],
      }
      await renderLanding()

      const section = (
        await screen.findByRole("heading", { name: "Od dobře hodnocených organizátorů" })
      ).closest("section")!
      expect(within(section).getByText("Organizátor · ★ 4,6 (12 hodnocení)")).toBeInTheDocument()
    })

    it("each section lists its events as links to their detail", async () => {
      await renderLanding()

      const section = (await screen.findByRole("heading", { name: "Tady chybíš" })).closest(
        "section",
      )!
      const links = within(section).getAllByRole("link", { name: /^Chybí \d$/ })
      expect(links.map((link) => link.getAttribute("href"))).toEqual([
        "/akce/Chybi1",
        "/akce/Chybi2",
        "/akce/Chybi3",
      ])
      // „Zobrazit všechny“ opens the quick pick „Tady chybíš“ for all of Czechia (no locality):
      // the section's rules, without one's own events — not the bare filter „Chybí lidé“ (QA-03)
      expect(within(section).getAllByRole("link", { name: /Zobrazit všechny/ })[0]).toHaveAttribute(
        "href",
        "/akce?obsazenost=chybi&lokalita=cele-cesko&vyber=tady-chybis",
      )
    })

    it("a section's „Zobrazit všechny“ opens its own quick pick, the same events (QA-A219)", async () => {
      await renderLanding()

      const section = (
        await screen.findByRole("heading", { name: "Od dobře hodnocených organizátorů" })
      ).closest("section")!
      expect(within(section).getAllByRole("link", { name: /Zobrazit všechny/ })[0]).toHaveAttribute(
        "href",
        expect.stringContaining("vyber=od-hodnocenych"),
      )
    })

    it("a section the API left out is not on the page, not even its heading", async () => {
      await renderLanding()

      await screen.findByRole("heading", { name: "Tady chybíš" })
      expect(screen.queryByRole("heading", { name: "Tento víkend" })).not.toBeInTheDocument()
      expect(screen.queryByRole("heading", { name: "Kousek od tebe" })).not.toBeInTheDocument()
      expect(screen.queryByRole("heading", { name: "Pro tebe" })).not.toBeInTheDocument()
    })

    it("the panel „Teď chybí jeden“ shows the highlighted event with numbers", async () => {
      await renderLanding()

      const title = await screen.findByRole("link", { name: "Volejbal na Pankráci" })
      const panel = title.closest("article")!
      expect(within(panel).getByText("Teď chybí jeden · za 4 dny")).toBeInTheDocument()
      expect(
        within(panel).getByText("5 z 10 už jde, do minima chybí 1. Přijď a akce se koná."),
      ).toBeInTheDocument()
    })

    it("hands the groups to the groups feature", async () => {
      await renderLanding()

      expect(await screen.findByText("1 skupin z API")).toBeInTheDocument()
    })

    it("a visitor has no „Parťáci v okolí“ (#474) nor „Tvoje nejbližší akce“ (N42)", async () => {
      await renderLanding()

      await screen.findByText("1 skupin z API")
      expect(screen.queryByText("Parťáci z partners")).not.toBeInTheDocument()
      expect(screen.queryByText("Nejbližší z events")).not.toBeInTheDocument()
    })

    it("without a locality lets the API decide; with ?lokalita= asks for its id", async () => {
      await renderLanding()
      await screen.findByRole("heading", { name: "Tady chybíš" })
      expect(homeRequests().at(-1)?.[1]).toEqual({ searchParams: undefined })

      get.mockClear()
      await renderLanding({ localitySlug: "praha-3" })
      await waitFor(() => expect(homeRequests()).toHaveLength(1))
      expect(homeRequests()[0]?.[1]).toEqual({ searchParams: { localityId: "l-praha-3" } })
    })
    it("Celé Česko picked on purpose asks for all of Czechia, never for the home locality (#299)", async () => {
      home = { ...signedInHome, locality: null }
      await renderLanding({ session: "signedIn", localitySlug: "cele-cesko" })

      await waitFor(() => expect(homeRequests()).toHaveLength(1))
      expect(homeRequests()[0]?.[1]).toEqual({ searchParams: { wholeCountry: "true" } })
    })

    it("without a locality of the page the API decides: no parameter", async () => {
      home = signedInHome
      await renderLanding({ session: "signedIn" })

      await waitFor(() => expect(homeRequests()).toHaveLength(1))
      expect(homeRequests()[0]?.[1]).toEqual({ searchParams: undefined })
    })
  })

  describe("signed in (Figma A-01p, A-01pd)", () => {
    beforeEach(() => {
      home = signedInHome
    })

    it("has the quick picks „Pro tebe“ as tabs, only for the sections that came, and no visitor parts", async () => {
      await renderLanding({ session: "signedIn" })

      expect(
        screen.getByRole("heading", { level: 1, name: "Tady se na tebe čeká." }),
      ).toBeInTheDocument()
      await screen.findByRole("heading", { name: "Pro tebe" })
      expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
        "Tady chybíš 3",
        "Podle tvých zájmů 2",
        "Kousek od tebe 1",
      ])
      expect(screen.queryByRole("heading", { name: "Jak to funguje" })).not.toBeInTheDocument()
      expect(screen.queryByRole("link", { name: "Zaregistrovat se" })).not.toBeInTheDocument()
      expect(screen.getByRole("link", { name: "Moje akce" })).toHaveAttribute("href", "/moje/akce")
    })

    it("„Podle tvých zájmů“ with no interests yet says so, not a reason that isn't true (QA-A221)", async () => {
      home = {
        ...signedInHome,
        sections: signedInHome.sections.map((section) =>
          section.key === "interests" ? { ...section, isRandom: true } : section,
        ),
      }
      await renderLanding({ session: "signedIn" })

      await userEvent.click(await screen.findByRole("tab", { name: /Podle tvých zájmů/ }))

      expect(await screen.findByText(/zatím nevíme, co tě baví/)).toBeInTheDocument()
      expect(screen.queryByText(/aktivity z tvého profilu/)).toBeNull()
    })

    it("a failed home says so with a retry and keeps „Tvoje nejbližší akce“ and „Parťáci v okolí“ (QA-A223)", async () => {
      home = new Error("offline")
      await renderLanding({ session: "signedIn" })

      const failed = await screen.findByText("Akce pro tebe se nepodařilo načíst")
      expect(screen.getByText("Parťáci z partners")).toBeInTheDocument()
      // first, as in the page that loaded (DESIGN.md › Tvoje nejbližší akce)
      expect(
        screen.getByText("Nejbližší z events").compareDocumentPosition(failed) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      home = signedInHome
      const retries = screen.getAllByRole("button", { name: "Zkusit znovu" })
      await userEvent.click(retries[retries.length - 1]!)
      expect(await screen.findByRole("heading", { name: "Pro tebe" })).toBeInTheDocument()
    })

    it("„Parťáci v okolí“ come after „Pro tebe“ and before the groups (#474)", async () => {
      home = {
        ...signedInHome,
        sections: [...signedInHome.sections, { key: "groups", groups: [group] }],
      }
      await renderLanding({ session: "signedIn" })

      const picks = await screen.findByRole("heading", { name: "Pro tebe" })
      const partners = screen.getByText("Parťáci z partners")
      const groups = screen.getByText("1 skupin z API")
      expect(
        picks.compareDocumentPosition(partners) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
      expect(
        partners.compareDocumentPosition(groups) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
    })

    it("„Tvoje nejbližší akce“ come first, before „Pro tebe“ (N42)", async () => {
      await renderLanding({ session: "signedIn" })

      const picks = await screen.findByRole("heading", { name: "Pro tebe" })
      expect(
        screen.getByText("Nejbližší z events").compareDocumentPosition(picks) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
    })

    it("a tab shows its own events", async () => {
      const user = userEvent.setup()
      await renderLanding({ session: "signedIn" })

      const panel = await screen.findByRole("tabpanel")
      expect(within(panel).getAllByRole("link", { name: /^Chybí \d$/ })).toHaveLength(3)
      expect(within(panel).getByText(/v okolí lokality Praha 3/)).toBeInTheDocument()

      await user.click(screen.getByRole("tab", { name: /Podle tvých zájmů/ }))

      const interests = screen.getByRole("tabpanel")
      expect(within(interests).getAllByRole("link", { name: /^Zájmy \d$/ })).toHaveLength(2)
      expect(within(interests).queryByRole("link", { name: /^Chybí/ })).not.toBeInTheDocument()
    })

    it("„Zobrazit všechny“ of a district opens /akce for its whole city", async () => {
      await renderLanding({ session: "signedIn" })

      const panel = await screen.findByRole("tabpanel")
      await waitFor(() =>
        expect(within(panel).getAllByRole("link", { name: /Zobrazit všechny/ })[0]).toHaveAttribute(
          "href",
          "/akce?obsazenost=chybi&lokalita=praha&vyber=tady-chybis",
        ),
      )
    })
  })

  it("while the session loads, no title shows that could swap out and nothing is fetched", async () => {
    await renderLanding({ session: "loading" })

    expect(screen.getByRole("heading", { level: 1 }).firstElementChild).toHaveClass("invisible")
    expect(homeRequests()).toHaveLength(0)
  })

  it("loading: the panel and a section keep their place", async () => {
    get.mockImplementation(((path: string) =>
      path === "home"
        ? // never answers
          ({ json: () => new Promise(() => undefined) } as never)
        : asJson(localities)) as never)
    await renderLanding()

    expect(screen.getAllByLabelText("Načítám akce")).toHaveLength(2)
  })

  describe("the panel without an event (Figma A-01 · Panel – bez akce)", () => {
    it("events elsewhere, none missing people: the events with free places", async () => {
      home = { locality: null, sections: [{ key: "popular", events: events("Zájem") }] }
      await renderLanding()

      expect(
        await screen.findByRole("heading", { name: "Všechny party jsou kompletní" }),
      ).toBeInTheDocument()
      expect(screen.getByRole("link", { name: "Akce s volnými místy" })).toHaveAttribute(
        "href",
        "/akce?lokalita=cele-cesko&obsazenost=volna",
      )
    })

    it("signed in, speaks only of the events one can join (review #263)", async () => {
      home = { locality: null, sections: [{ key: "weekend", events: events("Víkend") }] }
      await renderLanding({ session: "signedIn" })

      expect(
        await screen.findByText(/Akce v okolí, kam se můžeš přidat, mají svoje minimum\./),
      ).toBeInTheDocument()
    })

    it.each([
      [false, "Zaregistrovat se", "/signup"],
      [true, "Založit akci", "/akce/nova"],
    ])("nothing upcoming (signed in: %s): be the first — „%s“", async (isSignedIn, label, href) => {
      home = { locality: null, sections: [] }
      await renderLanding({ session: isSignedIn ? "signedIn" : "visitor" })

      const title = await screen.findByRole("heading", { name: "Buď první" })
      const panel = title.parentElement!
      expect(within(panel).getByRole("link", { name: label })).toHaveAttribute("href", href)
      // no section headings beyond the page's own blocks
      expect(screen.queryByRole("heading", { name: "Tady chybíš" })).not.toBeInTheDocument()
    })
  })

  it("all of Czechia with only one's own or full events: nothing to join, said of Czechia (QA-A224)", async () => {
    home = { locality: null, sections: [], hasLocalityEvents: true }
    await renderLanding({ session: "signedIn" })

    expect(await screen.findByText("V Česku teď není kam se přidat")).toBeInTheDocument()
    expect(screen.queryByText(/V okolí teď/)).toBeNull()
    expect(screen.queryByText(/žádná akce není/)).toBeNull()
  })

  it("a failed refetch keeps the loaded panel and sections (review #263)", async () => {
    await renderLanding()
    await screen.findByRole("heading", { name: "Tady chybíš" })

    home = new Error("offline")
    // as on window focus or after a mutation's invalidation
    await queryClient.refetchQueries()

    expect(queryClient.getQueryState(homeKeys.home(null, null))?.status).toBe("error")
    expect(screen.getByRole("link", { name: "Volejbal na Pankráci" })).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Tady chybíš" })).toBeInTheDocument()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("an error says so in the panel's place and retries", async () => {
    home = new Error("offline")
    const user = userEvent.setup()
    await renderLanding()

    expect(await screen.findByRole("alert")).toHaveTextContent("Akce se nepodařilo načíst")

    home = visitorHome
    await user.click(screen.getByRole("button", { name: "Zkusit znovu" }))

    expect(await screen.findByRole("heading", { name: "Tady chybíš" })).toBeInTheDocument()
  })

  describe("which locality the page is for (#299)", () => {
    const guess = (slug: string): LocalityState => ({
      slug,
      source: "ip",
      isPicked: false,
      pick: vi.fn(),
      forget: vi.fn(),
    })
    const policeHome: HomeBody = {
      locality: { id: "l-praha-3", slug: "praha-3", name: "Praha 3", source: "query" },
      isWidened: true,
      hasLocalityEvents: false,
      sections: [
        {
          key: "missing",
          events: [anEvent({ id: "n1", title: "Florbal v Trutnově", distanceKm: 22.7 })],
        },
      ],
    }

    it("a guess shows on its chip, and one tap dismisses it to all of Czechia", async () => {
      home = {
        ...visitorHome,
        locality: { id: "l-praha-3", slug: "praha-3", name: "Praha 3", source: "query" },
      }
      const onChange = vi.fn()
      await renderLanding({
        localitySlug: "praha-3",
        localityControl: { state: guess("praha-3"), onChange, onReset: vi.fn() },
      })

      expect(
        await screen.findByRole("button", { name: "Lokalita: Praha 3 · odhad" }),
      ).toBeInTheDocument()
      expect(screen.getByText("Ukazujeme akce pro lokalitu")).toBeInTheDocument()
      await userEvent.click(
        screen.getByRole("button", { name: "Zrušit odhad lokality, zobrazit celé Česko" }),
      )
      expect(onChange).toHaveBeenCalledWith("cele-cesko")
    })

    it("an empty locality: says so, and the sections are the nearest events with their distance", async () => {
      home = policeHome
      await renderLanding({
        localitySlug: "praha-3",
        localityControl: { state: guess("praha-3"), onChange: vi.fn(), onReset: vi.fn() },
      })

      expect(
        await screen.findByText((_, element) =>
          element?.tagName === "P"
            ? element.textContent ===
              "V okolí lokality Praha 3 teď žádná akce není. Ukazujeme nejbližší akce v okolí."
            : false,
        ),
      ).toBeInTheDocument()
      // not „v lokalitě Praha 3“: the events are around it
      expect(screen.getByText(/Těmhle akcím v okolí lokality Praha 3/)).toBeInTheDocument()
      const card = screen.getByRole("link", { name: "Florbal v Trutnově" }).closest("article")
      expect(card).toHaveTextContent("22,7 km")
      // „Zobrazit všechny“ opens the list the section promises: around the locality, as far as
      // its events go — not the empty locality (review #321)
      const more = new URL(
        screen.getAllByRole("link", { name: /Zobrazit všechny/ })[0]!.getAttribute("href")!,
        "http://localhost",
      )
      expect(more.pathname).toBe("/akce")
      // the router writes a number-like string as JSON („"25"“), as /akce's own okolí links
      const search = Object.fromEntries(
        [...more.searchParams].map(([key, value]) => [
          key,
          value.startsWith('"') ? JSON.parse(value) : value,
        ]),
      )
      // the quick pick's tab, with the section's okolí (QA-03)
      expect(search).toEqual({
        lokalita: "praha-3",
        okoli: "25",
        obsazenost: "chybi",
        vyber: "tady-chybis",
      })
    })

    it("only full events or one's own there: never says the locality is empty (review #321)", async () => {
      home = {
        ...policeHome,
        locality: { id: "l-praha", slug: "praha", name: "Praha", source: "query" },
        hasLocalityEvents: true,
      }
      await renderLanding({
        session: "signedIn",
        localitySlug: "praha",
        localityControl: { state: guess("praha"), onChange: vi.fn(), onReset: vi.fn() },
      })

      expect(
        await screen.findByText((_, element) =>
          element?.tagName === "P"
            ? element.textContent ===
              "V lokalitě Praha teď není akce, kam se dá přidat. Ukazujeme nejbližší akce v okolí."
            : false,
        ),
      ).toBeInTheDocument()
      expect(screen.queryByText(/žádná akce není/)).toBeNull()
    })

    it("nothing near to join either: says so, the line and the panel, never „žádná akce“ (review #321)", async () => {
      home = {
        locality: { id: "l-praha", slug: "praha", name: "Praha", source: "query" },
        isWidened: true,
        hasLocalityEvents: true,
        sections: [],
      }
      await renderLanding({
        localitySlug: "praha",
        localityControl: { state: guess("praha"), onChange: vi.fn(), onReset: vi.fn() },
      })

      expect(
        await screen.findByText((_, element) =>
          element?.tagName === "P"
            ? element.textContent ===
              "V lokalitě Praha ani v okolí teď není akce, kam se dá přidat."
            : false,
        ),
      ).toBeInTheDocument()
      expect(screen.getByText("V okolí teď není kam se přidat")).toBeInTheDocument()
      expect(screen.queryByText(/žádná akce není/)).toBeNull()
      expect(screen.queryByText("Ukazujeme akce pro lokalitu")).toBeNull()
    })

    it("names the locality the API answered for: an unknown ?lokalita= gets the home locality's sections (review #321)", async () => {
      home = { ...signedInHome }
      const state: LocalityState = {
        slug: "neznama-obec",
        source: "url",
        isPicked: true,
        pick: vi.fn(),
        forget: vi.fn(),
      }
      await renderLanding({
        session: "signedIn",
        localitySlug: "neznama-obec",
        localityControl: { state, onChange: vi.fn(), onReset: vi.fn() },
      })

      // a light chip: the default the API fell back to, not a pick
      const chip = await screen.findByRole("button", { name: "Lokalita: Praha 3" })
      expect(chip).not.toHaveClass("bg-foreground")
      expect(screen.queryByRole("button", { name: /neznama/i })).toBeNull()
    })

    it("a failed guess is no choice of all of Czechia: the API decides, the chip names the home locality (review #321)", async () => {
      home = { ...signedInHome }
      // useLocality after GET /api/geo/locality failed
      const state: LocalityState = {
        slug: "cele-cesko",
        source: "none",
        isPicked: false,
        pick: vi.fn(),
        forget: vi.fn(),
      }
      await renderLanding({
        session: "signedIn",
        localitySlug: pageLocalitySlug(state),
        localityControl: { state, onChange: vi.fn(), onReset: vi.fn() },
      })

      await waitFor(() => expect(homeRequests()).toHaveLength(1))
      expect(homeRequests()[0]?.[1]).toEqual({ searchParams: undefined })
      expect(await screen.findByRole("button", { name: "Lokalita: Praha 3" })).toBeInTheDocument()
    })

    it("× keeps the chip on screen and the keyboard's focus on it while the new sections load (review #321)", async () => {
      // Praha 3 guessed; all of Czechia is held back, as a slow network does
      const { promise: wholeCountry, resolve: release } = Promise.withResolvers<void>()
      get.mockImplementation(((
        path: string,
        options?: { searchParams?: Record<string, string> },
      ) => {
        if (path === "localities") return asJson(localities)
        if (options?.searchParams?.wholeCountry) {
          return {
            json: () => wholeCountry.then((): unknown => JSON.parse(JSON.stringify(visitorHome))),
          } as never
        }
        return asJson({
          ...visitorHome,
          locality: { id: "l-praha-3", slug: "praha-3", name: "Praha 3", source: "query" },
        })
      }) as never)

      function Page() {
        const [state, setState] = useState<LocalityState>(guess("praha-3"))
        const pick = (slug: string) =>
          setState({ ...state, slug, source: "remembered", isPicked: true })
        return (
          <LandingView
            isSignedIn={false}
            viewerId={null}
            localitySlug={pageLocalitySlug(state)}
            localityControl={{ state, onChange: pick, onReset: vi.fn() }}
            now={new Date("2026-11-08T10:00:00.000Z")}
          />
        )
      }
      queryClient = new QueryClient({ defaultOptions: { queries: { retry: 0 } } })
      await renderWithRouter(
        <QueryClientProvider client={queryClient}>
          <Page />
        </QueryClientProvider>,
      )

      const dismiss = await screen.findByRole("button", {
        name: "Zrušit odhad lokality, zobrazit celé Česko",
      })
      dismiss.focus()
      await userEvent.keyboard("{Enter}")

      // still loading all of Czechia: the old sections stay, the chip shows the new choice
      const chip = screen.getByRole("button", { name: "Lokalita: Celé Česko" })
      expect(chip).toHaveFocus()
      expect(screen.getByText("Ukazujeme akce pro lokalitu")).toBeInTheDocument()

      release()
      await waitFor(() =>
        expect(homeRequests().at(-1)?.[1]).toEqual({ searchParams: { wholeCountry: "true" } }),
      )
      expect(screen.getByRole("button", { name: "Lokalita: Celé Česko" })).toHaveFocus()
    })

    it("no chip without the page's locality control", async () => {
      home = visitorHome
      await renderLanding()

      await screen.findByText("Chybí 1")
      expect(screen.queryByRole("button", { name: /^Lokalita:/ })).not.toBeInTheDocument()
    })
  })
})

describe("pageLocalitySlug (review #321)", () => {
  const state = (slug: string, isPicked: boolean): LocalityState => ({
    slug,
    source: isPicked ? "remembered" : "none",
    isPicked,
    pick: vi.fn(),
    forget: vi.fn(),
  })

  it("Celé Česko only as a choice: a fallback lets the API decide", () => {
    expect(pageLocalitySlug(state("cele-cesko", true))).toBe("cele-cesko")
    expect(pageLocalitySlug(state("cele-cesko", false))).toBeUndefined()
  })

  it("any other locality as it is", () => {
    expect(pageLocalitySlug(state("brno", false))).toBe("brno")
    expect(pageLocalitySlug(state("brno", true))).toBe("brno")
  })
})
