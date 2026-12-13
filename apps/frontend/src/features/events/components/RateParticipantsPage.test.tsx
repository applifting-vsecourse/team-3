import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { eventDetailSchema } from "@/features/events/api/eventSchemas"
import { eventKeys } from "@/features/events/api/eventsQueryOptions"
import { ratingKeys } from "@/features/events/api/ratingQueryOptions"
import { participantRatingsSchema } from "@/features/events/api/ratingSchemas"

import { RateParticipantsPage } from "./RateParticipantsPage"

const { api, toast, FakeHTTPError } = vi.hoisted(() => {
  // An API refusal as ky hands it over: the status, and the body the API sent.
  class FakeHTTPError extends Error {
    response: { status: number }
    data: unknown
    constructor(status: number, data: { code?: string; message: string; participantId?: string }) {
      super(data.message)
      this.response = { status }
      this.data = data
    }
  }
  return {
    api: { get: vi.fn(), put: vi.fn() },
    toast: { success: vi.fn(), error: vi.fn() },
    FakeHTTPError,
  }
})
vi.mock("@/lib/api-client", () => ({
  api,
  HTTPError: FakeHTTPError,
  apiErrorCode: (error: unknown) =>
    error instanceof FakeHTTPError ? (error.data as { code?: string }).code : undefined,
}))
vi.mock("sonner", () => ({ toast }))

const asJson = (body: unknown) => ({ json: () => Promise.resolve(body) })
const refused = (error: Error) => ({ json: () => Promise.reject(error) })

// GET /api/events/e1 for its organizer
const detail = {
  id: "e1",
  title: "Volejbal na Letné",
  startsAt: "2026-10-19T16:00:00.000Z",
  endsAt: "2026-10-19T18:00:00.000Z",
  address: "Sportovní areál Letná, Milady Horákové, Praha 7",
  lat: 50.1,
  lng: 14.4,
  activity: {
    id: "a1",
    slug: "volejbal",
    name: "Volejbal",
    category: { id: "c1", slug: "tymove-sporty", name: "Týmové sporty", icon: "ball" },
  },
  locality: { id: "l1", slug: "praha-7", name: "Praha 7" },
  organizer: { id: "u-petra", nickname: "Petra Nováková", fullName: null },
  group: null,
  minParticipants: 4,
  maxParticipants: 12,
  approvedCount: 5,
  missingToMin: 0,
  freeSpots: 7,
  isFull: false,
  isPromoted: false,
  summary: null,
  distanceKm: null,
  description: null,
  approvalMode: "open",
  visibility: "public",
  status: "published",
  cancelReason: null,
  participants: [],
  myParticipation: null,
  viewerSignedIn: true,
  canManage: true,
  canEdit: true,
  canModerate: false,
  hiddenReason: null,
  hiddenWithGroup: false,
  hasNotifiedPast: false,
  saved: false,
}

// GET /api/events/e1/participant-ratings (#66)
const list = {
  participants: [
    { id: "u-jakub", nickname: "Jakub Král", fullName: null, rating: null, ratingDeleted: false },
    {
      id: "u-lucie",
      nickname: "Lucie Horáková",
      fullName: null,
      rating: { stars: 4, comment: "Skvělé nahrávky", updatedAt: "2026-10-20T08:00:00.000Z" },
      ratingDeleted: false,
    },
    { id: "u-eliska", nickname: "Eliška Malá", fullName: null, rating: null, ratingDeleted: true },
  ],
  ratableUntil: "2026-11-02T22:59:59.999Z",
  refusal: null,
}

let participants: unknown = list

// an answer still on its way: the promise never settles
const unanswered = () => ({ json: () => new Promise<never>(() => undefined) })

beforeEach(() => {
  participants = list
  api.get.mockReset()
  api.put.mockReset()
  toast.success.mockReset()
  toast.error.mockReset()
  api.get.mockImplementation((path: string) => {
    if (path === "events/e1/rating") {
      return refused(
        new FakeHTTPError(403, { code: "OWN_EVENT", message: "Svou vlastní akci hodnotit nejde." }),
      )
    }
    if (path === "events/e1") return asJson(detail)
    if (path === "events/e1/participant-ratings") {
      return participants instanceof Error ? refused(participants) : asJson(participants)
    }
    throw new Error(`unexpected ${path}`)
  })
})

const renderPage = (
  onSaved = vi.fn().mockResolvedValue(undefined),
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  { isLoaded = true } = {},
) => {
  // The page as it opens with its data (re-review #322): a test about the form doesn't race the
  // first load against findBy's one second, which a cold start on a slow machine overran. The
  // loading itself has its own tests (isLoaded: false, and every refusal or error).
  if (isLoaded && !(participants instanceof Error)) {
    client.setQueryData(eventKeys.detail("e1", "u-petra"), eventDetailSchema.parse(detail))
    client.setQueryData(
      ratingKeys.participants("e1", "u-petra"),
      participantRatingsSchema.parse(participants),
    )
  }
  return renderWithRouter(
    <QueryClientProvider client={client}>
      <RateParticipantsPage
        eventId="e1"
        viewerId="u-petra"
        onSaved={onSaved}
      />
    </QueryClientProvider>,
  )
}

type Saved = { participantId: string; stars: number; comment: string | null }

// PUT as the API does it: each participant's rating replaced, the new state sent back and kept
const serverSaves = () =>
  api.put.mockImplementation((_path: string, { json }: { json: { ratings: Saved[] } }) => {
    const current = participants as typeof list
    participants = {
      ...current,
      participants: current.participants.map((one) => {
        const saved = json.ratings.find((rating) => rating.participantId === one.id)
        return saved
          ? {
              ...one,
              rating: {
                stars: saved.stars,
                comment: saved.comment,
                updatedAt: "2026-10-21T08:00:00.000Z",
              },
            }
          : one
      }),
    }
    return asJson(participants)
  })

// Text goes in at once: the tests are about what the form does with it, not about each key,
// which re-renders the whole form and made the slowest tests time out under load (re-review #322)
const fill = async (user: ReturnType<typeof userEvent.setup>, field: HTMLElement, text: string) => {
  await user.click(field)
  await user.paste(text)
}

const row = (name: string) =>
  screen.getByText(name, { selector: "a, p, span:not(.sr-only)" }).closest("li")!

describe("/akce/:id/hodnoceni for the organizer (Figma D-05, #66)", () => {
  it("after saving, who got no comment of their own is still „Jako všichni“ (review #322)", async () => {
    const user = userEvent.setup()
    participants = {
      ...list,
      participants: [
        {
          id: "u-jakub",
          nickname: "Jakub Král",
          fullName: null,
          rating: null,
          ratingDeleted: false,
        },
        {
          id: "u-martin",
          nickname: "Martin Černý",
          fullName: null,
          rating: null,
          ratingDeleted: false,
        },
        list.participants[1],
      ],
    }
    serverSaves()
    await renderPage()
    await screen.findByText("Účastníci (3)")

    await fill(user, screen.getByLabelText("Komentář pro všechny (nepovinné)"), "Díky za hru!")
    await user.click(screen.getByRole("button", { name: "Uložit hodnocení" }))
    // the outcome itself, not the button that is there all along
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalled())

    // after saving: the common comment isn't theirs
    for (const name of ["Jakub Král", "Martin Černý"]) {
      expect(within(row(name)).getByText("Jako všichni")).toBeInTheDocument()
      expect(within(row(name)).queryByRole("textbox")).not.toBeInTheDocument()
    }
    expect(
      within(row("Lucie Horáková")).getByText("Uloženo: 4 hvězdy a vlastní komentář"),
    ).toBeInTheDocument()
  })

  it("coming back: „Všem stejně“ is read back, a new common comment reaches them (review #322)", async () => {
    const user = userEvent.setup()
    const saved = { stars: 5, comment: "Díky za hru!", updatedAt: "2026-10-21T08:00:00.000Z" }
    participants = {
      ...list,
      participants: [
        {
          id: "u-jakub",
          nickname: "Jakub Král",
          fullName: null,
          rating: saved,
          ratingDeleted: false,
        },
        {
          id: "u-martin",
          nickname: "Martin Černý",
          fullName: null,
          rating: saved,
          ratingDeleted: false,
        },
        list.participants[1],
      ],
    }
    await renderPage()
    await screen.findByText("Účastníci (3)")
    expect(screen.getByLabelText("Komentář pro všechny (nepovinné)")).toHaveValue("Díky za hru!")
    for (const name of ["Jakub Král", "Martin Černý"]) {
      expect(within(row(name)).getByText("Jako všichni")).toBeInTheDocument()
    }

    // a new common comment reaches them again, not Lucie with her own
    const comment = screen.getByLabelText("Komentář pro všechny (nepovinné)")
    await user.clear(comment)
    await fill(user, comment, "Příště zase!")
    await user.click(screen.getByRole("button", { name: "Uložit hodnocení" }))
    expect(api.put).toHaveBeenLastCalledWith("events/e1/participant-ratings", {
      json: {
        ratings: [
          { participantId: "u-jakub", stars: 5, comment: "Příště zase!" },
          { participantId: "u-martin", stars: 5, comment: "Příště zase!" },
          { participantId: "u-lucie", stars: 4, comment: "Skvělé nahrávky" },
        ],
      },
    })
  })

  it("loads the event and the participants: band, „Všem stejně“, one row each", async () => {
    await renderPage(undefined, undefined, { isLoaded: false })

    expect(
      await screen.findByRole("heading", { level: 1, name: "Ohodnoť účastníky" }),
    ).toBeInTheDocument()
    expect(await screen.findByText("Účastníci (3)")).toBeInTheDocument()
    expect(
      screen.getByText(
        "Volejbal na Letné · Po 19. 10. · Sportovní areál Letná, Praha 7 · sešlo se 5 lidí",
      ),
    ).toBeInTheDocument()
    // „Všem stejně“ starts at 5 stars
    const common = screen.getByRole("radiogroup", { name: "Všem stejně" })
    expect(within(common).getByRole("radio", { name: "5 z 5 hvězd" })).toBeChecked()
    expect(screen.getByLabelText("Komentář pro všechny (nepovinné)")).toHaveValue("")

    expect(within(row("Jakub Král")).getByText("Jako všichni")).toBeInTheDocument()
    expect(
      within(row("Lucie Horáková")).getByText("Uloženo: 4 hvězdy a vlastní komentář"),
    ).toBeInTheDocument()
    expect(within(row("Lucie Horáková")).getByRole("textbox")).toHaveValue("Skvělé nahrávky")
    // a rating a superadmin deleted can't be given again
    expect(within(row("Eliška Malá")).getByText("Hodnocení odstranil správce")).toBeInTheDocument()
    expect(within(row("Eliška Malá")).queryByRole("radiogroup")).not.toBeInTheDocument()

    expect(
      screen.getByText(
        /^Hodnotit jde 14 dní po akci, tedy do .+, a do té doby hodnocení změníš\. /,
      ),
    ).toBeInTheDocument()
    // the participant's side isn't there
    expect(screen.queryByText("Jak se akce povedla?")).not.toBeInTheDocument()
    expect(screen.queryByText("Svou akci nehodnotíš")).not.toBeInTheDocument()
  })

  it("saves everyone at once: the common stars and comment, and each one's own", async () => {
    const user = userEvent.setup()
    const onSaved = vi.fn().mockResolvedValue(undefined)
    serverSaves()
    await renderPage(onSaved)
    await screen.findByText("Účastníci (3)")

    const common = screen.getByRole("radiogroup", { name: "Všem stejně" })
    await user.click(within(common).getByRole("radio", { name: "4 z 5 hvězd" }))
    await fill(user, screen.getByLabelText("Komentář pro všechny (nepovinné)"), "Díky za hru!")
    // Jakub follows the common rating; his stars show it
    const jakub = row("Jakub Král")
    expect(within(jakub).getByRole("radio", { name: "4 z 5 hvězd" })).toBeChecked()
    await user.click(within(jakub).getByRole("radio", { name: "3 z 5 hvězd" }))
    expect(within(jakub).getByText("Upraveno: 3 hvězdy")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Uložit hodnocení" }))

    expect(api.put).toHaveBeenCalledWith("events/e1/participant-ratings", {
      json: {
        ratings: [
          { participantId: "u-jakub", stars: 3, comment: "Díky za hru!" },
          { participantId: "u-lucie", stars: 4, comment: "Skvělé nahrávky" },
        ],
      },
    })
    expect(await screen.findByText("Uloženo: 4 hvězdy a vlastní komentář")).toBeInTheDocument()
    expect(toast.success).toHaveBeenCalledWith("Hodnocení účastníků je uložené")
    expect(onSaved).toHaveBeenCalled()
  })

  it("„Použít pro všechny“ puts everyone back to the common rating", async () => {
    const user = userEvent.setup()
    api.put.mockReturnValue(asJson(list))
    await renderPage()
    await screen.findByText("Účastníci (3)")

    await user.click(screen.getByRole("button", { name: "Použít pro všechny" }))
    // Lucie has her own comment: asked first, nothing changes before „Přepsat“ (QA-A039)
    const dialog = await screen.findByRole("dialog", {
      name: "Přepsat vlastní hodnocení u 1 člověka?",
    })
    expect(within(row("Lucie Horáková")).queryByText("Jako všichni")).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole("button", { name: "Přepsat" }))
    expect(within(row("Lucie Horáková")).getByText("Jako všichni")).toBeInTheDocument()
    expect(within(row("Lucie Horáková")).queryByRole("textbox")).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Uložit hodnocení" }))
    expect(api.put).toHaveBeenCalledWith("events/e1/participant-ratings", {
      json: {
        ratings: [
          { participantId: "u-jakub", stars: 5, comment: null },
          { participantId: "u-lucie", stars: 5, comment: null },
        ],
      },
    })
  })

  it("„Zpět“ in the question keeps everyone's own rating (QA-A039)", async () => {
    const user = userEvent.setup()
    api.put.mockReturnValue(asJson(list))
    await renderPage()
    await screen.findByText("Účastníci (3)")

    await user.click(screen.getByRole("button", { name: "Použít pro všechny" }))
    const dialog = await screen.findByRole("dialog")
    await user.click(within(dialog).getByRole("button", { name: "Zpět" }))

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(within(row("Lucie Horáková")).queryByText("Jako všichni")).not.toBeInTheDocument()
  })

  it("„Přidat vlastní komentář“ opens one for that participant", async () => {
    const user = userEvent.setup()
    api.put.mockReturnValue(asJson(list))
    await renderPage()
    await screen.findByText("Účastníci (3)")

    const jakub = row("Jakub Král")
    await user.click(within(jakub).getByRole("button", { name: "Přidat vlastní komentář" }))
    await fill(user, within(jakub).getByLabelText("Vlastní komentář (nepovinné)"), "Super smeče")
    expect(within(jakub).getByText("Upraveno: 5 hvězd a vlastní komentář")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Uložit hodnocení" }))
    expect(api.put).toHaveBeenCalledWith("events/e1/participant-ratings", {
      json: {
        ratings: [
          { participantId: "u-jakub", stars: 5, comment: "Super smeče" },
          { participantId: "u-lucie", stars: 4, comment: "Skvělé nahrávky" },
        ],
      },
    })
  })

  it("a refusal about one participant: they are left out, the rest can be saved (review #322)", async () => {
    const user = userEvent.setup()
    api.put.mockReturnValueOnce(
      refused(
        new FakeHTTPError(409, {
          code: "NOT_APPROVED",
          message: "Jakub Král už na akci není.",
          participantId: "u-jakub",
        }),
      ),
    )
    await renderPage()
    await screen.findByText("Účastníci (3)")

    await user.click(within(row("Lucie Horáková")).getByRole("radio", { name: "2 z 5 hvězd" }))
    await user.click(screen.getByRole("button", { name: "Uložit hodnocení" }))

    const jakub = row("Jakub Král")
    expect(await within(jakub).findByRole("alert")).toHaveTextContent("Jakub Král už na akci není.")
    expect(within(jakub).getByText("Neuloží se")).toBeInTheDocument()
    // no stars left to carry a stale aria-invalid
    expect(within(jakub).queryByRole("radiogroup")).not.toBeInTheDocument()
    // Lucie's edit stays
    expect(within(row("Lucie Horáková")).getByText(/^Upraveno: 2 hvězdy/)).toBeInTheDocument()
    expect(toast.error).toHaveBeenCalledWith("Jakub Král už na akci není.")

    // the next save goes without him, and goes through
    serverSaves()
    await user.click(screen.getByRole("button", { name: "Uložit hodnocení" }))
    expect(api.put).toHaveBeenLastCalledWith("events/e1/participant-ratings", {
      json: { ratings: [{ participantId: "u-lucie", stars: 2, comment: "Skvělé nahrávky" }] },
    })
    expect(await screen.findByText("Uloženo: 2 hvězdy a vlastní komentář")).toBeInTheDocument()
  })

  it("the list read again after a refusal: who isn't on it goes, the edits stay", async () => {
    const user = userEvent.setup()
    api.put.mockImplementationOnce(() => {
      // meanwhile Jakub was removed from the event
      participants = { ...list, participants: list.participants.slice(1) }
      return refused(
        new FakeHTTPError(409, {
          code: "NOT_APPROVED",
          message: "Jakub Král už na akci není.",
          participantId: "u-jakub",
        }),
      )
    })
    await renderPage()
    await screen.findByText("Účastníci (3)")

    await user.click(within(row("Lucie Horáková")).getByRole("radio", { name: "2 z 5 hvězd" }))
    await user.click(screen.getByRole("button", { name: "Uložit hodnocení" }))

    expect(await screen.findByText("Účastníci (2)")).toBeInTheDocument()
    expect(screen.queryByText("Jakub Král")).not.toBeInTheDocument()
    expect(within(row("Lucie Horáková")).getByText(/^Upraveno: 2 hvězdy/)).toBeInTheDocument()
  })

  it("another tab saved: the untouched rows show it, the edited ones stay (review #322)", async () => {
    const user = userEvent.setup()
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    await renderPage(undefined, client)
    await screen.findByText("Účastníci (3)")

    await user.click(within(row("Jakub Král")).getByRole("radio", { name: "3 z 5 hvězd" }))
    // tab B saved Lucie anew; this tab reads the list again (focus)
    participants = {
      ...list,
      participants: list.participants.map((one) =>
        one.id === "u-lucie"
          ? {
              ...one,
              rating: { stars: 2, comment: "Z jiného tabu", updatedAt: "2026-10-22T08:00:00.000Z" },
            }
          : one,
      ),
    }
    await act(() => client.invalidateQueries())

    const lucie = row("Lucie Horáková")
    expect(
      await within(lucie).findByText("Uloženo: 2 hvězdy a vlastní komentář"),
    ).toBeInTheDocument()
    expect(within(lucie).getByRole("textbox")).toHaveValue("Z jiného tabu")
    expect(within(row("Jakub Král")).getByText("Upraveno: 3 hvězdy")).toBeInTheDocument()
  })

  it("a row's own comment error goes once the comment is fixed", async () => {
    const user = userEvent.setup()
    await renderPage()
    await screen.findByText("Účastníci (3)")

    const comment = within(row("Lucie Horáková")).getByLabelText("Vlastní komentář (nepovinné)")
    await user.click(comment)
    await user.paste("a".repeat(501))
    await user.click(screen.getByRole("button", { name: "Uložit hodnocení" }))
    expect(comment).toHaveAttribute("aria-invalid", "true")

    await user.clear(comment)
    await fill(user, comment, "Kratší")
    expect(comment).toHaveAttribute("aria-invalid", "false")
    expect(screen.queryByText("Komentář může mít nejvýš 500 znaků")).not.toBeInTheDocument()
  })

  it("saved, but the answer can't be read: no failure reported, the list is read again (review #322)", async () => {
    const user = userEvent.setup()
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined)
    api.put.mockReturnValue(asJson({ unexpected: true }))
    await renderPage()
    await screen.findByText("Účastníci (3)")
    const reads = () =>
      api.get.mock.calls.filter(([path]) => path === "events/e1/participant-ratings").length
    const before = reads()

    await user.click(screen.getByRole("button", { name: "Uložit hodnocení" }))

    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Hodnocení účastníků je uložené"),
    )
    expect(toast.error).not.toHaveBeenCalled()
    await vi.waitFor(() => expect(reads()).toBeGreaterThan(before))
    error.mockRestore()
  })

  it("a common comment ending with a new line keeps everyone „Jako všichni“ after saving (re-review #322)", async () => {
    const user = userEvent.setup()
    participants = {
      ...list,
      participants: [
        {
          id: "u-jakub",
          nickname: "Jakub Král",
          fullName: null,
          rating: null,
          ratingDeleted: false,
        },
        {
          id: "u-martin",
          nickname: "Martin Černý",
          fullName: null,
          rating: null,
          ratingDeleted: false,
        },
      ],
    }
    serverSaves()
    await renderPage()
    await screen.findByText("Účastníci (2)")

    await fill(user, screen.getByLabelText("Komentář pro všechny (nepovinné)"), "Super akce!\n")
    await user.click(screen.getByRole("button", { name: "Uložit hodnocení" }))
    expect(api.put).toHaveBeenCalledWith("events/e1/participant-ratings", {
      json: {
        ratings: [
          { participantId: "u-jakub", stars: 5, comment: "Super akce!" },
          { participantId: "u-martin", stars: 5, comment: "Super akce!" },
        ],
      },
    })
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalled())
    for (const name of ["Jakub Král", "Martin Černý"]) {
      expect(within(row(name)).getByText("Jako všichni")).toBeInTheDocument()
    }
  })

  it("a comment over 500 characters isn't sent", async () => {
    const user = userEvent.setup()
    await renderPage()
    await screen.findByText("Účastníci (3)")

    const comment = screen.getByLabelText("Komentář pro všechny (nepovinné)")
    await user.click(comment)
    await user.paste("a".repeat(501))
    await user.click(screen.getByRole("button", { name: "Uložit hodnocení" }))

    expect(screen.getByText("Komentář může mít nejvýš 500 znaků")).toBeInTheDocument()
    expect(comment).toHaveAttribute("aria-invalid", "true")
    expect(api.put).not.toHaveBeenCalled()
  })

  it.each([
    ["EVENT_NOT_HELD", "Akce se nekonala"],
    ["RATING_WINDOW_CLOSED", "Hodnotit už nejde"],
    ["EVENT_NOT_ENDED", "Hodnotit půjde, až akce skončí"],
  ])("%s: says why instead of the form", async (refusal, title) => {
    participants = { ...list, refusal }
    await renderPage()

    expect(await screen.findByText(title)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Uložit hodnocení" })).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Zpět na akci" })).toHaveAttribute(
      "href",
      "/akce/e1#sprava",
    )
  })

  it("before the event ends, no past event's card: it would say it took place (review #322)", async () => {
    participants = { ...list, refusal: "EVENT_NOT_ENDED" }
    await renderPage()

    expect(await screen.findByText("Hodnotit půjde, až akce skončí")).toBeInTheDocument()
    expect(screen.queryByText("Proběhlo")).not.toBeInTheDocument()
    expect(screen.queryByText(/^Sešlo se/)).not.toBeInTheDocument()
  })

  it("a participant's own comment over 500 characters is marked at that comment", async () => {
    const user = userEvent.setup()
    await renderPage()
    await screen.findByText("Účastníci (3)")

    const comment = within(row("Lucie Horáková")).getByLabelText("Vlastní komentář (nepovinné)")
    await user.clear(comment)
    await user.click(comment)
    await user.paste("a".repeat(501))
    await user.click(screen.getByRole("button", { name: "Uložit hodnocení" }))

    expect(comment).toHaveAttribute("aria-invalid", "true")
    expect(comment).toHaveAccessibleDescription("Komentář může mít nejvýš 500 znaků")
    expect(api.put).not.toHaveBeenCalled()
  })

  it("an answer that explains comes first, even when the event's detail failed too (review #322)", async () => {
    participants = new FakeHTTPError(403, {
      code: "NOT_ORGANIZER",
      message: "Účastníky hodnotí jen organizátor akce.",
    })
    api.get.mockImplementation((path: string) => {
      if (path === "events/e1") {
        return refused(new FakeHTTPError(500, { message: "Něco se pokazilo." }))
      }
      return refused(participants as Error)
    })
    await renderPage()

    expect(await screen.findByText("Účastníky hodnotí jen organizátor akce")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Zkusit znovu" })).not.toBeInTheDocument()
  })

  it("not the organizer: the refusal is said once, then the way to rate the event (#451)", async () => {
    participants = new FakeHTTPError(403, {
      code: "NOT_ORGANIZER",
      message: "Účastníky hodnotí jen organizátor akce.",
    })
    await renderPage()

    expect(await screen.findByText("Účastníky hodnotí jen organizátor akce")).toBeInTheDocument()
    // not the API's message again under the title
    expect(screen.queryByText("Účastníky hodnotí jen organizátor akce.")).not.toBeInTheDocument()
    // true for anyone who isn't the organizer, a participant or not
    expect(screen.getByText(/Akci a jejího organizátora hodnotí účastníci\./)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Ohodnotit akci" })).toHaveAttribute(
      "href",
      "/akce/e1/hodnoceni",
    )
  })

  it("not the organizer: the band's arrow leads to the event's detail, not to its management (#451, review v #504)", async () => {
    participants = new FakeHTTPError(403, {
      code: "NOT_ORGANIZER",
      message: "Účastníky hodnotí jen organizátor akce.",
    })
    await renderPage()

    await screen.findByText("Účastníky hodnotí jen organizátor akce")
    // management would only say „Akci spravuje jen její organizátor.“ and stop there
    expect(screen.getByRole("link", { name: "Detail akce" })).toHaveAttribute("href", "/akce/e1")
    expect(screen.queryByRole("link", { name: "Správa akce" })).not.toBeInTheDocument()
  })

  it("not the organizer: no „Správa akce“ while the refusal is on its way, the detail decides (#451)", async () => {
    // the participants never answer: only the detail says who organizes it
    api.get.mockImplementation((path: string) => {
      if (path === "events/e1") {
        return asJson({
          ...detail,
          organizer: { id: "u-jana", nickname: "Jana Malá", fullName: null },
        })
      }
      if (path === "events/e1/participant-ratings") return unanswered()
      throw new Error(`unexpected ${path}`)
    })
    await renderPage(undefined, undefined, { isLoaded: false })

    expect(await screen.findByText(/Volejbal na Letné/)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Detail akce" })).toHaveAttribute("href", "/akce/e1")
    expect(screen.queryByRole("link", { name: "Správa akce" })).not.toBeInTheDocument()
  })

  it("before anything has answered: the arrow leads to the detail, never to a refusal (#451)", async () => {
    api.get.mockImplementation(unanswered)
    await renderPage(undefined, undefined, { isLoaded: false })

    expect(screen.getByRole("link", { name: "Detail akce" })).toHaveAttribute("href", "/akce/e1")
    expect(screen.queryByRole("link", { name: "Správa akce" })).not.toBeInTheDocument()
  })

  it("the organizer: the arrow leads back to the detail, where the management is now (#557)", async () => {
    await renderPage()

    expect(await screen.findByRole("link", { name: "Detail akce" })).toHaveAttribute(
      "href",
      "/akce/e1",
    )
    expect(screen.queryByRole("link", { name: "Správa akce" })).not.toBeInTheDocument()
  })

  it("„Zkusit znovu“ reads again only what failed (review #322)", async () => {
    const user = userEvent.setup()
    participants = new FakeHTTPError(500, { message: "Něco se pokazilo na naší straně." })
    await renderPage()
    const reads = (path: string) => api.get.mock.calls.filter(([one]) => one === path).length

    const retry = await screen.findByRole("button", { name: "Zkusit znovu" })
    participants = list
    await user.click(retry)

    expect(await screen.findByText("Účastníci (3)")).toBeInTheDocument()
    expect(reads("events/e1/participant-ratings")).toBe(2)
    expect(reads("events/e1")).toBe(1)
  })

  it("nobody else came: nothing to rate", async () => {
    participants = { ...list, participants: [] }
    api.get.mockImplementation((path: string) =>
      path === "events/e1" ? asJson({ ...detail, approvedCount: 0 }) : asJson(participants),
    )
    await renderPage()

    expect(await screen.findByText("Není koho hodnotit")).toBeInTheDocument()
    expect(await screen.findByText(/Na akci kromě tebe nikdo nebyl\./)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Uložit hodnocení" })).not.toBeInTheDocument()
  })

  it("only people off the app came besides the organizer: says they aren't rated (QA-A130)", async () => {
    participants = { ...list, participants: [] }
    api.get.mockImplementation((path: string) =>
      path === "events/e1"
        ? asJson({ ...detail, approvedCount: 0, offAppCount: 4 })
        : asJson(participants),
    )
    await renderPage()

    expect(
      await screen.findByText(/Na akci byli kromě tebe jen lidé mimo aplikaci, ty se nehodnotí\./),
    ).toBeInTheDocument()
  })

  it("the others came, but have deleted their accounts since: says so, not that nobody came (QA-A170)", async () => {
    participants = { ...list, participants: [] }
    await renderPage()

    expect(
      await screen.findByText(/Ostatní účastníci si mezitím smazali účet\./),
    ).toBeInTheDocument()
    expect(screen.queryByText(/nikdo nebyl/)).not.toBeInTheDocument()
  })
})

describe("leaving D-05 with unsaved ratings (#332)", () => {
  const question = () => screen.queryByRole("dialog", { name: "Odejít bez uložení?" })
  const profileOf = (name: string) => within(row(name)).getByRole("link", { name })

  it("an unsaved rating and a click on the participant's profile: asked; „Zůstat“ keeps the page and the rating", async () => {
    const user = userEvent.setup()
    const { router } = await renderPage()
    await screen.findByText("Účastníci (3)")
    const start = router.state.location.pathname

    await user.click(within(row("Jakub Král")).getByRole("radio", { name: "3 z 5 hvězd" }))
    await user.click(profileOf("Jakub Král"))

    const dialog = await screen.findByRole("dialog", { name: "Odejít bez uložení?" })
    expect(dialog).toHaveTextContent("Neuložené hodnocení se ztratí.")
    await user.click(within(dialog).getByRole("button", { name: "Zůstat" }))

    await vi.waitFor(() => expect(question()).not.toBeInTheDocument())
    expect(router.state.location.pathname).toBe(start)
    expect(within(row("Jakub Král")).getByText("Upraveno: 3 hvězdy")).toBeInTheDocument()
    expect(within(row("Jakub Král")).getByRole("radio", { name: "3 z 5 hvězd" })).toBeChecked()
  })

  it("„Odejít“ goes to the profile, unsaved", async () => {
    const user = userEvent.setup()
    const { router } = await renderPage()
    await screen.findByText("Účastníci (3)")

    await fill(user, screen.getByLabelText("Komentář pro všechny (nepovinné)"), "Díky za hru!")
    await user.click(profileOf("Jakub Král"))
    await user.click(await screen.findByRole("button", { name: "Odejít" }))

    await vi.waitFor(() => expect(router.state.location.pathname).toBe("/uzivatele/u-jakub"))
    expect(api.put).not.toHaveBeenCalled()
  })

  it("nothing changed: the profile opens without a question", async () => {
    const user = userEvent.setup()
    const { router } = await renderPage()
    await screen.findByText("Účastníci (3)")

    await user.click(profileOf("Lucie Horáková"))

    await vi.waitFor(() => expect(router.state.location.pathname).toBe("/uzivatele/u-lucie"))
    expect(question()).not.toBeInTheDocument()
  })

  it("once saved: the profile opens without a question", async () => {
    const user = userEvent.setup()
    serverSaves()
    const { router } = await renderPage()
    await screen.findByText("Účastníci (3)")

    await user.click(within(row("Jakub Král")).getByRole("radio", { name: "3 z 5 hvězd" }))
    await user.click(screen.getByRole("button", { name: "Uložit hodnocení" }))
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalled())
    await user.click(profileOf("Jakub Král"))

    await vi.waitFor(() => expect(router.state.location.pathname).toBe("/uzivatele/u-jakub"))
    expect(question()).not.toBeInTheDocument()
  })

  it("while saving: no question, the ratings are on their way", async () => {
    const user = userEvent.setup()
    api.put.mockReturnValue(unanswered())
    const { router } = await renderPage()
    await screen.findByText("Účastníci (3)")

    await user.click(within(row("Jakub Král")).getByRole("radio", { name: "3 z 5 hvězd" }))
    await user.click(screen.getByRole("button", { name: "Uložit hodnocení" }))
    await user.click(profileOf("Jakub Král"))

    await vi.waitFor(() => expect(router.state.location.pathname).toBe("/uzivatele/u-jakub"))
    expect(question()).not.toBeInTheDocument()
  })

  it("a change put back is nothing to lose: no question", async () => {
    const user = userEvent.setup()
    const { router } = await renderPage()
    await screen.findByText("Účastníci (3)")

    const common = screen.getByRole("radiogroup", { name: "Všem stejně" })
    await user.click(within(common).getByRole("radio", { name: "4 z 5 hvězd" }))
    await user.click(within(common).getByRole("radio", { name: "5 z 5 hvězd" }))
    await user.click(profileOf("Jakub Král"))

    await vi.waitFor(() => expect(router.state.location.pathname).toBe("/uzivatele/u-jakub"))
    expect(question()).not.toBeInTheDocument()
  })

  it("„Neuloženo: N hodnocení“ at the button while something is unsaved, gone once saved", async () => {
    const user = userEvent.setup()
    serverSaves()
    await renderPage()
    await screen.findByText("Účastníci (3)")
    const unsaved = () => screen.queryByText(/^Neuloženo:/)
    expect(unsaved()).not.toBeInTheDocument()

    await user.click(within(row("Jakub Král")).getByRole("radio", { name: "3 z 5 hvězd" }))
    expect(unsaved()).toHaveTextContent("Neuloženo: 1 hodnocení")
    await user.click(within(row("Lucie Horáková")).getByRole("radio", { name: "2 z 5 hvězd" }))
    expect(unsaved()).toHaveTextContent("Neuloženo: 2 hodnocení")
    // the button says it too, for a screen reader on it
    expect(screen.getByRole("button", { name: "Uložit hodnocení" })).toHaveAccessibleDescription(
      "Neuloženo: 2 hodnocení",
    )
    // put back: one less
    await user.click(within(row("Lucie Horáková")).getByRole("radio", { name: "4 z 5 hvězd" }))
    expect(unsaved()).toHaveTextContent("Neuloženo: 1 hodnocení")

    await user.click(screen.getByRole("button", { name: "Uložit hodnocení" }))
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalled())
    expect(unsaved()).not.toBeInTheDocument()
  })
})
