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
    targetState: "active",
    rating: null,
    reported: null,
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
    targetState: "active",
    rating: null,
    reported: null,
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

const person = (id: string, name: string, isGone = false) => ({ id, name, isGone })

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
    expect(event).toHaveTextContent("Poznámka: V popisu prodává permanentky.")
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
        Promise.resolve({ reports: [{ ...reports[1], targetState: "blocked" }], openCount: 1 }),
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
  // review #545: a deleted account's profile is „nenalezeno“ too; the API sends no label
  it("a deleted account or event is a line, not a link", async () => {
    api.get.mockReturnValue({
      json: () =>
        Promise.resolve({
          reports: [
            { ...reports[0], targetLabel: null },
            { ...reports[1], targetLabel: null },
          ],
          openCount: 2,
        }),
    })
    await show()

    const section = await screen.findByRole("region", { name: "Nahlášení (2)" })
    expect(section).toHaveTextContent("Akce · už neexistuje")
    expect(section).toHaveTextContent("Uživatel · účet je zrušený")
    expect(within(section).queryByRole("link")).not.toBeInTheDocument()
  })
})

describe("AdminReports — groups and ratings (#67)", () => {
  const group = {
    ...reports[0],
    id: "r3",
    targetType: "group",
    targetId: "g1",
    targetLabel: "Deskovky Nusle",
    note: null,
  }
  const participantRating = {
    ...reports[0],
    id: "r4",
    targetType: "participant_rating",
    targetId: "pr1",
    targetLabel: "Volejbal na Ladronce",
    reason: "inappropriate",
    note: "Tohle o mně není pravda.",
    rating: {
      stars: 1,
      organizerStars: null,
      comment: "Nespolehlivý, nechodí.",
      author: person("org", "Petra Malá"),
      participant: person("u5", "Jakub Král"),
      isOnPublicProfile: true,
      event: { id: "e1", title: "Volejbal na Ladronce" },
    },
  }
  const eventRating = {
    ...reports[0],
    id: "r5",
    targetType: "rating",
    targetId: "ra1",
    targetLabel: "Deskovky",
    note: null,
    rating: {
      stars: 2,
      organizerStars: 1,
      comment: "Kupte si radši moje hry na …",
      author: person("u9", "Spam Spamovič", true),
      participant: null,
      isOnPublicProfile: false,
      event: { id: "e2", title: "Deskovky" },
    },
  }
  const showQueue = (list: unknown[]) => {
    api.get.mockReturnValue({
      json: () => Promise.resolve({ reports: list, openCount: list.length }),
    })
    return show()
  }

  it("a group with a link to its page; a deactivated one says so and keeps it", async () => {
    await showQueue([group, { ...group, id: "r6", targetState: "deactivated" }])

    const [active, inactive] = await screen.findAllByRole("listitem")
    expect(active).toHaveTextContent("Skupina · Deskovky Nusle")
    expect(within(active!).getByRole("link", { name: "Deskovky Nusle" })).toHaveAttribute(
      "href",
      "/skupiny/g1",
    )
    expect(inactive).toHaveTextContent("Skupina · Deskovky Nusle · neaktivní")
    expect(within(inactive!).getByRole("link", { name: "Deskovky Nusle" })).toBeInTheDocument()
  })

  it("an organizer's rating of a participant: the profile it is on, the text, its author", async () => {
    await showQueue([participantRating])

    const [item] = await screen.findAllByRole("listitem")
    expect(item).toHaveTextContent("Hodnocení · účastníka Jakub Král")
    expect(within(item!).getByRole("link", { name: "Jakub Král" })).toHaveAttribute(
      "href",
      "/uzivatele/u5",
    )
    expect(item).toHaveTextContent("★ 1 · od Petra Malá · Volejbal na Ladronce")
    expect(within(item!).getByRole("link", { name: "Petra Malá" })).toHaveAttribute(
      "href",
      "/uzivatele/org",
    )
    expect(item).toHaveTextContent("„Nespolehlivý, nechodí.“")
    // the reporter's note stays apart from the reported text
    expect(item).toHaveTextContent("Poznámka: Tohle o mně není pravda.")
    expect(
      within(item!).getByRole("button", { name: "Vyřešeno: hodnocení · Volejbal na Ladronce" }),
    ).toBeInTheDocument()
  })

  it("a participant's rating of an event: the event, both stars, a blocked author without a link", async () => {
    await showQueue([eventRating])

    const [item] = await screen.findAllByRole("listitem")
    expect(item).toHaveTextContent("Hodnocení · akce Deskovky")
    expect(within(item!).getByRole("link", { name: "Deskovky" })).toHaveAttribute(
      "href",
      "/akce/e2",
    )
    expect(item).toHaveTextContent("akce ★ 2 · organizátor ★ 1 · od Spam Spamovič")
    expect(within(item!).queryByRole("link", { name: "Spam Spamovič" })).not.toBeInTheDocument()
  })

  it("a deleted rating without what was reported is a line", async () => {
    await showQueue([{ ...eventRating, targetLabel: null, rating: null }])

    expect(await screen.findByRole("region", { name: "Nahlášení (1)" })).toHaveTextContent(
      "Hodnocení už neexistuje",
    )
  })

  const asReported = {
    stars: 1,
    organizerStars: null,
    comment: "Nespolehlivý, nechodí.",
  }

  it("unchanged since reported: the text once, without „Nahlášeno“ (#67)", async () => {
    await showQueue([{ ...participantRating, reported: asReported }])

    const [item] = await screen.findAllByRole("listitem")
    expect(item).toHaveTextContent("★ 1 · od Petra Malá · Volejbal na Ladronce")
    expect(item).toHaveTextContent("„Nespolehlivý, nechodí.“")
    expect(item).not.toHaveTextContent("Nahlášeno:")
    expect(item).not.toHaveTextContent("Teď:")
  })

  it("edited since reported: what was reported and what it says now (#67)", async () => {
    await showQueue([
      {
        ...participantRating,
        reported: asReported,
        rating: { ...participantRating.rating, stars: 3, comment: "Byl to omyl." },
      },
    ])

    const [item] = await screen.findAllByRole("listitem")
    expect(item).toHaveTextContent("Hodnocení · účastníka Jakub Král")
    expect(item).toHaveTextContent("od Petra Malá · Volejbal na Ladronce")
    expect(within(item!).getByText("Nahlášeno:").parentElement).toHaveTextContent(
      "Nahlášeno: ★ 1 „Nespolehlivý, nechodí.“",
    )
    expect(within(item!).getByText("Teď:").parentElement).toHaveTextContent(
      "Teď: ★ 3 „Byl to omyl.“",
    )
  })

  it("an edit that dropped the comment says so; a rating's both stars (#67)", async () => {
    await showQueue([
      {
        ...eventRating,
        reported: { stars: 2, organizerStars: 1, comment: "Kupte si radši moje hry na …" },
        rating: { ...eventRating.rating, comment: null },
      },
    ])

    const [item] = await screen.findAllByRole("listitem")
    expect(within(item!).getByText("Nahlášeno:").parentElement).toHaveTextContent(
      "Nahlášeno: akce ★ 2 · organizátor ★ 1 „Kupte si radši moje hry na …“",
    )
    expect(within(item!).getByText("Teď:").parentElement).toHaveTextContent(
      "Teď: akce ★ 2 · organizátor ★ 1 · bez komentáře",
    )
  })

  it("a deleted rating keeps what was reported (#67)", async () => {
    await showQueue([
      { ...participantRating, targetLabel: null, rating: null, reported: asReported },
    ])

    const [item] = await screen.findAllByRole("listitem")
    expect(item).toHaveTextContent("Hodnocení už neexistuje")
    expect(item).toHaveTextContent("Nahlášeno: ★ 1 „Nespolehlivý, nechodí.“")
    expect(item).not.toHaveTextContent("Teď:")
  })

  it("stars alone, unchanged since reported: the stars and „bez komentáře“ (#67)", async () => {
    await showQueue([
      {
        ...participantRating,
        rating: { ...participantRating.rating, comment: null },
        reported: { stars: 1, organizerStars: null, comment: null },
      },
    ])

    const [item] = await screen.findAllByRole("listitem")
    expect(item).toHaveTextContent("★ 1 · od Petra Malá")
    expect(item).toHaveTextContent("bez komentáře")
    expect(item).not.toHaveTextContent("Nahlášeno:")
  })

  it("stars alone, a comment added since: both (#67)", async () => {
    await showQueue([
      {
        ...participantRating,
        reported: { stars: 1, organizerStars: null, comment: null },
      },
    ])

    const [item] = await screen.findAllByRole("listitem")
    expect(within(item!).getByText("Nahlášeno:").parentElement).toHaveTextContent(
      "Nahlášeno: ★ 1 · bez komentáře",
    )
    expect(within(item!).getByText("Teď:").parentElement).toHaveTextContent(
      "Teď: ★ 1 „Nespolehlivý, nechodí.“",
    )
  })

  it("a participant's rating at a members-only event: the name, the link is the event (review #605)", async () => {
    await showQueue([
      { ...participantRating, rating: { ...participantRating.rating, isOnPublicProfile: false } },
    ])

    const [item] = await screen.findAllByRole("listitem")
    expect(item).toHaveTextContent("Hodnocení · účastníka Jakub Král")
    expect(within(item!).queryByRole("link", { name: "Jakub Král" })).not.toBeInTheDocument()
    expect(within(item!).getByRole("link", { name: "Volejbal na Ladronce" })).toHaveAttribute(
      "href",
      "/akce/e1",
    )
  })
})
