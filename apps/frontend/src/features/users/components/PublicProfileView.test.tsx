import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import type {
  PublicOrganizedEvent,
  PublicProfile,
  PublicUpcomingEvent,
} from "@/features/users/api/publicProfile"

import { PublicProfileView } from "./PublicProfileView"

const empty = { average: null, count: 0 }
const profile = (changes: Partial<PublicProfile> = {}): PublicProfile => ({
  id: "user",
  nickname: "Jana S.",
  fullName: null,
  interests: [{ id: "run", name: "Běh" }],
  participantSummary: empty,
  organizerSummary: empty,
  eventSummary: empty,
  participantRatings: [],
  organizedEvents: [],
  organizingEvents: [],
  bio: null,
  photoKey: null,
  pastEvents: null,
  friendship: null,
  upcomingEvents: null,
  ...changes,
})

// the events feature's PastEventCard, whose texts PastEventCard.test.tsx checks
const card = (event: PublicOrganizedEvent) => (
  <a href={`/akce/${event.id}`}>
    {event.title} · {event.approvedCount} · {event.activity.slug}
  </a>
)

// the events feature's EventCard, whose badges EventCard.test.tsx checks
const upcomingCard = (event: PublicUpcomingEvent) => <a href={`/akce/${event.id}`}>{event.title}</a>

describe("public profile", () => {
  it("with the visited events hidden, the ratings say who sees them, the average stays (QA-A165)", async () => {
    await renderWithRouter(
      <PublicProfileView
        profile={profile({ participantSummary: { average: 4, count: 3 }, pastEvents: null })}
        onRetry={vi.fn()}
        renderOrganizedEvent={card}
        renderUpcomingEvent={upcomingCard}
      />,
    )
    expect(
      screen.getByText(
        "Jednotlivá hodnocení vidí jen ti, komu profil ukazuje navštívené akce. Počítají se do průměru.",
      ),
    ).toBeInTheDocument()
    expect(
      screen.queryByText("Další hodnocení jsou z neveřejných akcí, počítají se jen do průměru."),
    ).toBeNull()
  })

  it("shows only public identity, interests and empty ratings; hides absent organized-event history", async () => {
    await renderWithRouter(
      <PublicProfileView
        profile={profile()}
        onRetry={vi.fn()}
        renderOrganizedEvent={card}
        renderUpcomingEvent={upcomingCard}
      />,
    )
    const name = screen.getByRole("heading", { level: 1, name: "Jana S." })
    // who it is sits in the dark band with the way back (DESIGN.md › Layout)
    expect(name.closest(".on-hero")).not.toBeNull()
    expect(screen.getByRole("link", { name: "Všechny akce" })).toHaveAttribute("href", "/akce")
    expect(screen.getByText("Běh").closest(".on-hero")).not.toBeNull()
    // no ratings at all: said once in the band, the empty rating sections left out (#528)
    expect(screen.getByText("Zatím bez hodnocení")).toBeInTheDocument()
    expect(
      screen.queryAllByText(/zatím bez hodnocení/i).filter((text) => !text.closest("[hidden]")),
    ).toHaveLength(1)
    expect(screen.queryByText(/Zatím žádné hodnocení/)).not.toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Jako účastník" })).not.toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Jako organizátor" })).not.toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Pořádané akce" })).not.toBeInTheDocument()
    expect(screen.queryByRole("link", { name: /upravit|přihlásit/i })).not.toBeInTheDocument()
  })
  it("rated only as a participant: the organizer's empty section left out, the band says it once (#528)", async () => {
    await renderWithRouter(
      <PublicProfileView
        profile={profile({ participantSummary: { average: 5, count: 1 } })}
        onRetry={vi.fn()}
        renderOrganizedEvent={card}
        renderUpcomingEvent={upcomingCard}
      />,
    )

    expect(
      screen.getByText("Jako účastník ★ 5 (1 hodnocení) · Jako organizátor zatím bez hodnocení"),
    ).toBeInTheDocument()
    expect(screen.getByRole("heading", { level: 2, name: "Jako účastník" })).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Jako organizátor" })).not.toBeInTheDocument()
  })
  it("shows ratings and counts, links public references, renders comments as text and explains ratings left out from non-public events", async () => {
    await renderWithRouter(
      <PublicProfileView
        onRetry={vi.fn()}
        renderOrganizedEvent={card}
        renderUpcomingEvent={upcomingCard}
        profile={profile({
          participantSummary: { average: 4.5, count: 2 },
          organizerSummary: { average: 3.5, count: 1 },
          eventSummary: { average: 4, count: 1 },
          pastEvents: [],
          participantRatings: [
            {
              id: "r1",
              stars: 5,
              comment: "<script>untrusted()</script>",
              createdAt: new Date("2026-11-01"),
              author: { id: "host", nickname: "Petr", fullName: null },
              event: { id: "public-event", title: "Veřejný volejbal" },
            },
          ],
          organizedEvents: [
            {
              id: "past-event",
              title: "Společný běh",
              startsAt: new Date("2026-10-25"),
              endsAt: null,
              localityName: "Praha",
              activityName: "Běh",
              address: "Stromovka, Praha 7",
              locality: { id: "praha", slug: "praha", name: "Praha" },
              activity: {
                id: "beh",
                slug: "beh",
                name: "Běh",
                category: { id: "sport", slug: "sport", name: "Sport", icon: "ball" },
              },
              approvedCount: 3,
              offAppCount: 0,
              missingToMin: 0,
              rating: { average: 4, count: 1 },
            },
          ],
        })}
      />,
    )
    expect(screen.getByText("★ 4,5")).toBeInTheDocument()
    expect(screen.getByText("(2 hodnocení)")).toBeInTheDocument()
    // two columns on desktop (DESIGN.md › Layout), each heading with one keyword
    const participant = screen.getByRole("heading", { level: 2, name: "Jako účastník" })
    expect(participant.closest('[class~="lg:grid-cols-2"]')).not.toBeNull()
    expect(participant.querySelector(".highlight-keyword")).toHaveTextContent("účastník")
    // the band sums up both roles (DESIGN.md › Copy: an average always shows its count)
    expect(
      screen.getByText("Jako účastník ★ 4,5 (2 hodnocení) · Jako organizátor ★ 3,5 (1 hodnocení)"),
    ).toBeInTheDocument()
    expect(screen.getByRole("img", { name: "5 z 5 hvězd" })).toBeInTheDocument()
    expect(screen.getByText("<script>untrusted()</script>")).toBeInTheDocument()
    expect(document.querySelector("script")).toBeNull()
    expect(screen.getByRole("link", { name: "Petr" })).toHaveAttribute("href", "/uzivatele/host")
    expect(screen.getByRole("link", { name: "Veřejný volejbal" })).toHaveAttribute(
      "href",
      "/akce/public-event",
    )
    expect(
      screen.getByText("Další hodnocení jsou z neveřejných akcí, počítají se jen do průměru."),
    ).toBeInTheDocument()
    const organized = screen.getByRole("heading", { level: 2, name: "Pořádané akce" })
    expect(organized.querySelector(".highlight-keyword")).toHaveTextContent("Pořádané")
    expect(screen.getByRole("link", { name: "Společný běh · 3 · beh" })).toHaveAttribute(
      "href",
      "/akce/past-event",
    )
  })
  it("shows a loading state, an unavailable profile, and a retryable error without stale profile data", async () => {
    const retry = vi.fn()
    const view = await renderWithRouter(
      <PublicProfileView
        isLoading
        onRetry={retry}
        renderOrganizedEvent={card}
        renderUpcomingEvent={upcomingCard}
      />,
    )
    expect(screen.getByRole("status")).toHaveTextContent("Načítání profilu")
    view.rerender(
      <PublicProfileView
        isNotFound
        onRetry={retry}
        renderOrganizedEvent={card}
        renderUpcomingEvent={upcomingCard}
      />,
    )
    expect(screen.getByRole("heading", { name: "Profil nenalezen" })).toBeInTheDocument()
    view.rerender(
      <PublicProfileView
        profile={profile()}
        error={new Error("offline")}
        onRetry={retry}
        renderOrganizedEvent={card}
        renderUpcomingEvent={upcomingCard}
      />,
    )
    expect(screen.getByRole("alert")).toBeInTheDocument()
    expect(screen.queryByText("Jana S.")).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Zkusit znovu" }))
    expect(retry).toHaveBeenCalledOnce()
  })
})

const anUpcomingEvent = (id: string, title: string): PublicUpcomingEvent => ({
  id,
  title,
  startsAt: new Date("2026-11-25T17:00:00Z"),
  endsAt: null,
  address: "Sportovní hala Prosek, Praha 9",
  lat: 50.1,
  lng: 14.5,
  activity: {
    id: "a1",
    slug: "florbal",
    name: "Florbal",
    category: { id: "c1", slug: "tymove-sporty", name: "Týmové sporty", icon: "ball" },
  },
  locality: { id: "l1", slug: "praha-9", name: "Praha 9" },
  organizer: { id: "org", nickname: "Tomáš", fullName: null },
  group: null,
  minParticipants: 6,
  maxParticipants: 12,
  approvalMode: "open",
  approvedCount: 5,
  offAppCount: 0,
  missingToMin: 1,
  freeSpots: 7,
  isFull: false,
  isPromoted: false,
  summary: null,
  distanceKm: null,
})

describe("friends on the public profile (#307, Figma B-07f, B-07g)", () => {
  const show = (changes: Partial<PublicProfile>) =>
    renderWithRouter(
      <PublicProfileView
        profile={profile(changes)}
        onRetry={vi.fn()}
        renderOrganizedEvent={card}
        renderUpcomingEvent={upcomingCard}
        friendshipAction={<button type="button">Přidat do přátel</button>}
      />,
    )
  const upcoming = () => screen.getByRole("region", { name: "Kam jde" })

  it("a friend sees Kam jde: the events the API sent, and that they are only those open to them", async () => {
    await show({
      friendship: "friends",
      upcomingEvents: [anUpcomingEvent("e1", "Florbal – trénink"), anUpcomingEvent("e2", "Běh")],
    })

    expect(Array.from(upcoming().querySelectorAll("li"), (item) => item.textContent)).toEqual([
      "Florbal – trénink",
      "Běh",
    ])
    expect(
      screen.getByText("Jen akce, které ještě neskončily a jsou přístupné i tobě."),
    ).toBeInTheDocument()
    expect(upcoming().querySelector(".highlight-keyword")).toHaveTextContent("jde")
  })

  it("a friend going nowhere yet", async () => {
    await show({ friendship: "friends", upcomingEvents: [] })

    expect(screen.getByText("Zatím nemá žádné nadcházející akce.")).toBeInTheDocument()
  })

  it.each([
    ["a visitor", null],
    ["no friend", "none"],
    ["my request waits", "outgoing"],
    ["their request waits", "incoming"],
  ] as const)("%s: only that friends see where they go", async (_case, friendship) => {
    await show({ friendship })

    expect(screen.getByText("Kam chodí, vidí jen přátelé.")).toBeInTheDocument()
    expect(upcoming().querySelector("li")).toBeNull()
  })

  it("on one's own profile no Kam jde: one's events are in Moje", async () => {
    await show({ friendship: "self" })

    expect(screen.queryByRole("region", { name: "Kam jde" })).not.toBeInTheDocument()
  })

  it("the friendship's block tops the first column, Kam jde the second (Figma B-07fd)", async () => {
    await show({
      friendship: "none",
      participantSummary: { average: 4, count: 1 },
      organizerSummary: { average: 5, count: 1 },
    })

    const block = screen.getByRole("button", { name: "Přidat do přátel" })
    const participant = screen.getByRole("heading", { level: 2, name: "Jako účastník" })
    expect(
      block.compareDocumentPosition(participant) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    const organizer = screen.getByRole("heading", { level: 2, name: "Jako organizátor" })
    expect(
      upcoming().compareDocumentPosition(organizer) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })
})

describe("a visitor through the person's invite (#554)", () => {
  const show = (changes: Partial<PublicProfile> = {}) =>
    renderWithRouter(
      <PublicProfileView
        profile={profile(changes)}
        onRetry={vi.fn()}
        renderOrganizedEvent={card}
        renderUpcomingEvent={upcomingCard}
        friendshipAction={<button type="button">Přidat do přátel</button>}
        inviteWall={
          <section aria-label="Pozvánka">
            <p>Chceš vidět, na jaké akce Jana S. chodí?</p>
          </section>
        }
      />,
    )

  it("the header stays readable: name and interests in the band", async () => {
    await show()
    expect(screen.getByRole("heading", { level: 1, name: "Jana S." })).toBeInTheDocument()
    expect(screen.getByText("Běh").closest(".on-hero")).not.toBeNull()
  })

  it("the wall takes the friendship block's place at the top, and Kam jde isn't repeated", async () => {
    // rated, so the ratings' section shows (#528 hides it without any)
    await show({ participantSummary: { average: 5, count: 1 } })
    const wall = screen.getByRole("region", { name: "Pozvánka" })
    expect(screen.queryByRole("button", { name: "Přidat do přátel" })).not.toBeInTheDocument()
    expect(screen.queryByText("Kam chodí, vidí jen přátelé.")).not.toBeInTheDocument()
    // first in the first column: on a phone right under the band
    const participant = screen.getByRole("heading", { level: 2, name: "Jako účastník" })
    expect(
      wall.compareDocumentPosition(participant) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it("without the wall, the ordinary visitor's profile", async () => {
    await renderWithRouter(
      <PublicProfileView
        profile={profile()}
        onRetry={vi.fn()}
        renderOrganizedEvent={card}
        renderUpcomingEvent={upcomingCard}
        friendshipAction={<button type="button">Přidat do přátel</button>}
      />,
    )
    expect(screen.getByRole("button", { name: "Přidat do přátel" })).toBeInTheDocument()
    expect(screen.getByText("Kam chodí, vidí jen přátelé.")).toBeInTheDocument()
  })
})

describe("photo, bio and visited events (B-014, #64)", () => {
  const pastEvent = (id: string, title: string): PublicOrganizedEvent => ({
    id,
    title,
    startsAt: new Date("2026-11-01T10:00:00Z"),
    endsAt: null,
    localityName: "Praha",
    activityName: "Volejbal",
    address: "Hala Strahov",
    locality: { id: "p", slug: "praha", name: "Praha" },
    activity: {
      id: "v",
      slug: "volejbal",
      name: "Volejbal",
      category: { id: "s", slug: "sport", name: "Sport", icon: "ball" },
    },
    approvedCount: 6,
    offAppCount: 0,
    missingToMin: 0,
    rating: { average: null, count: 0 },
  })
  const render = (changes: Partial<PublicProfile>) =>
    renderWithRouter(
      <PublicProfileView
        profile={profile(changes)}
        onRetry={vi.fn()}
        renderOrganizedEvent={card}
        renderUpcomingEvent={upcomingCard}
      />,
    )

  it("shows the photo, the bio as written and the visited events the person shows", async () => {
    const { container } = await render({
      photoKey: "photo-key",
      bio: "Hraju volejbal.\nA ráda vařím.",
      pastEvents: [pastEvent("e1", "Volejbal v hale")],
    })

    const photo = container.querySelector(".on-hero img")
    expect(photo?.getAttribute("src")).toMatch(/\/images\/photo-key\/small$/)
    expect(screen.getByRole("heading", { level: 2, name: "O mně" })).toBeInTheDocument()
    expect(screen.getByText(/Hraju volejbal\.\s+A ráda vařím\./)).toBeInTheDocument()
    const visited = screen.getByRole("region", { name: "Navštívené akce" })
    expect(visited).toHaveTextContent("Volejbal v hale")
  })

  it("hidden or empty: initials, no about me and no visited events", async () => {
    const { container } = await render({})

    expect(container.querySelector(".on-hero img")).toBeNull()
    expect(screen.getByText("JS")).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "O mně" })).not.toBeInTheDocument()
    expect(screen.queryByRole("region", { name: "Navštívené akce" })).not.toBeInTheDocument()
  })

  it("says so when the person shows visited events but has none yet", async () => {
    await render({ pastEvents: [] })

    expect(screen.getByRole("region", { name: "Navštívené akce" })).toHaveTextContent(
      "Zatím žádná proběhlá veřejná akce.",
    )
  })
})

describe("the full name (#346)", () => {
  it("a stranger sees the nickname alone, the close one the full name under it in the band", async () => {
    const { rerender } = await renderWithRouter(
      <PublicProfileView
        profile={profile()}
        onRetry={vi.fn()}
        renderOrganizedEvent={() => null}
        renderUpcomingEvent={() => null}
      />,
    )
    expect(screen.getByRole("heading", { level: 1, name: "Jana S." })).toBeInTheDocument()
    expect(screen.queryByText("Jana Svobodová")).not.toBeInTheDocument()

    rerender(
      <PublicProfileView
        profile={profile({ fullName: "Jana Svobodová" })}
        onRetry={vi.fn()}
        renderOrganizedEvent={() => null}
        renderUpcomingEvent={() => null}
      />,
    )
    expect(screen.getByText("Jana Svobodová").closest(".on-hero")).not.toBeNull()
  })
})

describe("„Nahlásit“ under a participant's rating (#67)", () => {
  it("the route's button sits in the rating it reports", async () => {
    await renderWithRouter(
      <PublicProfileView
        onRetry={vi.fn()}
        renderOrganizedEvent={card}
        renderUpcomingEvent={upcomingCard}
        renderRatingReport={(rating) => <button type="button">Nahlásit {rating.id}</button>}
        profile={profile({
          participantSummary: { average: 1, count: 1 },
          participantRatings: [
            {
              id: "pr1",
              stars: 1,
              comment: "Nespolehlivý.",
              createdAt: new Date("2026-11-01"),
              author: { id: "host", nickname: "Petr", fullName: null },
              event: { id: "public-event", title: "Veřejný volejbal" },
            },
          ],
        })}
      />,
    )

    const section = screen.getByRole("region", { name: "Jako účastník" })
    const [item] = within(section).getAllByRole("listitem")
    expect(within(item!).getByRole("button", { name: "Nahlásit pr1" })).toBeInTheDocument()
  })
})

describe("Pořádá on the public profile (QA-A013)", () => {
  const show = (changes: Partial<PublicProfile>) =>
    renderWithRouter(
      <PublicProfileView
        profile={profile(changes)}
        onRetry={vi.fn()}
        renderOrganizedEvent={card}
        renderUpcomingEvent={upcomingCard}
      />,
    )

  it("a visitor sees the upcoming public events the person organizes", async () => {
    await show({ organizingEvents: [anUpcomingEvent("e1", "Ranní plavání")] })

    const section = screen.getByRole("region", { name: "Pořádá" })
    expect(within(section).getByRole("link", { name: "Ranní plavání" })).toHaveAttribute(
      "href",
      "/akce/e1",
    )
  })

  it("nothing organized, no section", async () => {
    await show({})

    expect(screen.queryByRole("region", { name: "Pořádá" })).not.toBeInTheDocument()
  })

  it("a friend doesn't get an event twice: what is in Kam jde stays out of Pořádá", async () => {
    const swim = anUpcomingEvent("e1", "Ranní plavání")
    await show({
      friendship: "friends",
      upcomingEvents: [swim],
      organizingEvents: [swim, anUpcomingEvent("e2", "Večerní běh")],
    })

    const section = screen.getByRole("region", { name: "Pořádá" })
    expect(Array.from(section.querySelectorAll("li"), (item) => item.textContent)).toEqual([
      "Večerní běh",
    ])
  })
})
