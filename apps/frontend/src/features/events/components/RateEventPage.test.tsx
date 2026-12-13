import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createBrowserHistory } from "@tanstack/react-router"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { useReturnAfterRating } from "@/features/events/hooks/useReturnAfterRating"
import { anEventDetail } from "@/features/events/test/anEvent"

import { RateEventPage } from "./RateEventPage"

const { api, toast, FakeHTTPError } = vi.hoisted(() => {
  // An API refusal as ky hands it over: the status, and the body the API sent.
  class FakeHTTPError extends Error {
    response: { status: number }
    data: unknown
    constructor(status: number, data: { code?: string; message: string }) {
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

// what GET /api/events/:id/rating sends (#66)
const event = {
  id: "e1",
  title: "Volejbal na Letné",
  startsAt: "2026-10-19T16:00:00.000Z",
  endsAt: "2026-10-19T18:00:00.000Z",
  address: "Sportovní areál Letná, Milady Horákové, Praha 7",
  status: "published",
  activity: {
    id: "a1",
    slug: "volejbal",
    name: "Volejbal",
    category: { id: "c1", slug: "tymove-sporty", name: "Týmové sporty", icon: "ball" },
  },
  locality: { id: "l1", slug: "praha-7", name: "Praha 7" },
  organizer: { id: "u-petra", nickname: "Petra Nováková", fullName: null },
  group: null,
  approvedCount: 5,
  missingToMin: 0,
}
const fresh = {
  event,
  rating: null,
  ratableUntil: "2026-11-02T18:00:00.000Z",
  refusal: null,
}
const given = {
  ...fresh,
  rating: {
    eventStars: 5,
    organizerStars: 4,
    comment: "Skvělá parta, příště zase.",
    updatedAt: "2026-10-20T08:00:00.000Z",
  },
}

let answer: unknown = fresh
// GET /api/events/e1: the public detail, or a refusal (a members-only event, a deleted one)
let detailAnswer: unknown = new FakeHTTPError(404, { message: "Akce nenalezena." })

beforeEach(() => {
  answer = fresh
  detailAnswer = new FakeHTTPError(404, { message: "Akce nenalezena." })
  api.get.mockReset()
  api.put.mockReset()
  toast.success.mockReset()
  toast.error.mockReset()
  api.get.mockImplementation((path: string) => {
    if (path !== "events/e1/rating" && path !== "events/e1") throw new Error(`unexpected ${path}`)
    const current = path === "events/e1" ? detailAnswer : answer
    if (current instanceof Error) return { json: () => Promise.reject(current) }
    return asJson(current)
  })
})

const renderPage = (onSaved = vi.fn().mockResolvedValue(undefined)) =>
  renderWithRouter(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <RateEventPage
        eventId="e1"
        viewerId="u-jakub"
        onSaved={onSaved}
      />
    </QueryClientProvider>,
  )

describe("/akce/:id/hodnoceni for a participant (Figma C-03, #66)", () => {
  it("the event's card shows the organizer's own image (#77)", async () => {
    answer = { ...fresh, event: { ...event, imageKey: "k-plakat" } }
    const { container } = await renderPage()

    await screen.findByRole("heading", { name: "Volejbal na Letné" })
    expect(container.querySelector("[data-slot=event-photo] img")?.getAttribute("src")).toMatch(
      /\/images\/k-plakat$/,
    )
  })

  it("shows the band, the event's card, the two questions and the comment", async () => {
    await renderPage()

    expect(
      screen.getByRole("heading", { level: 1, name: "Ohodnoť akci" }).closest(".on-hero"),
    ).not.toBeNull()
    expect(
      await screen.findByText(
        "Volejbal na Letné · Po 19. 10. · Sportovní areál Letná, Praha 7 · sešlo se 5 lidí",
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Volejbal na Letné" })).toBeInTheDocument()
    // the card doesn't open the detail: a former member of the group gets a 403 there (#315)
    expect(screen.queryByRole("link", { name: "Volejbal na Letné" })).not.toBeInTheDocument()
    // the questions name the star groups; they aren't <label>s of a field (#315)
    for (const question of ["Jak se akce povedla?", "Jak hodnotíš organizátora?"]) {
      expect(screen.getByText(question).tagName).toBe("P")
    }
    expect(screen.getByRole("radiogroup", { name: "Jak se akce povedla?" })).toBeInTheDocument()
    expect(
      screen.getByRole("radiogroup", { name: "Jak hodnotíš organizátora?" }),
    ).toBeInTheDocument()
    expect(screen.getByText("Petra Nováková · organizátor")).toBeInTheDocument()
    expect(screen.getByLabelText("Komentář (nepovinné)")).toHaveValue("")
    expect(screen.getByRole("button", { name: "Odeslat hodnocení" })).toBeInTheDocument()
    expect(
      screen.getByText(
        "Hodnotit jde 14 dní po akci, tedy do pondělí 2. 11., a do té doby hodnocení změníš.",
      ),
    ).toBeInTheDocument()
  })

  it("without history (the e-mail's link) the way back leads to Moje › Proběhlé (#367)", async () => {
    await renderPage()

    expect(screen.getByRole("link", { name: "Proběhlé akce" })).toHaveAttribute(
      "href",
      "/moje/akce?tab=probehle",
    )
  })

  it("never asks for the event's detail: a former member of the group doesn't get it", async () => {
    await renderPage()
    await screen.findByRole("button", { name: "Odeslat hodnocení" })

    expect(api.get.mock.calls.map(([path]) => path as string)).toEqual(["events/e1/rating"])
  })

  it("without stars, it says so at both questions and sends nothing", async () => {
    const user = userEvent.setup()
    await renderPage()

    await user.click(await screen.findByRole("button", { name: "Odeslat hodnocení" }))

    expect(await screen.findAllByText("Vyber 1 až 5 hvězdiček")).toHaveLength(2)
    expect(api.put).not.toHaveBeenCalled()
  })

  it("sends the stars and the trimmed comment, then shows the rating as saved", async () => {
    const user = userEvent.setup()
    const onSaved = vi.fn().mockResolvedValue(undefined)
    api.put.mockReturnValue(asJson(given))
    await renderPage(onSaved)

    const event = await screen.findByRole("radiogroup", { name: "Jak se akce povedla?" })
    await user.click(within(event).getByRole("radio", { name: "5 z 5 hvězd" }))
    const organizer = screen.getByRole("radiogroup", { name: "Jak hodnotíš organizátora?" })
    await user.click(within(organizer).getByRole("radio", { name: "4 z 5 hvězd" }))
    await user.type(screen.getByLabelText("Komentář (nepovinné)"), "  Skvělá parta, příště zase. ")
    await user.click(screen.getByRole("button", { name: "Odeslat hodnocení" }))

    expect(api.put).toHaveBeenCalledWith("events/e1/rating", {
      json: { eventStars: 5, organizerStars: 4, comment: "Skvělá parta, příště zase." },
    })
    expect(await screen.findByRole("button", { name: "Uložit změny" })).toBeInTheDocument()
    expect(toast.success).toHaveBeenCalledWith("Díky, hodnocení je uložené")
    expect(onSaved).toHaveBeenCalled()
  })

  it("an earlier rating fills the form in; an emptied comment is sent as none", async () => {
    const user = userEvent.setup()
    answer = given
    api.put.mockReturnValue(asJson({ ...given, rating: { ...given.rating, comment: null } }))
    await renderPage()

    const event = await screen.findByRole("radiogroup", { name: "Jak se akce povedla?" })
    expect(within(event).getByRole("radio", { name: "5 z 5 hvězd" })).toBeChecked()
    const comment = screen.getByLabelText("Komentář (nepovinné)")
    expect(comment).toHaveValue("Skvělá parta, příště zase.")
    // #369: it says this changes the rating given before
    // #369: „Upravit hodnocení“ in the phone's bar, „Uprav hodnocení“ in the desktop band
    const heading = screen.getByRole("heading", { level: 1 })
    expect(within(heading).getByText("Upravit hodnocení")).toHaveClass("md:hidden")
    expect(within(heading).getByText("Uprav hodnocení")).toHaveClass("hidden", "md:inline")
    // Figma C-03e: the day without the year, and that nothing changes before saving
    expect(screen.getByText("Upravuješ své hodnocení z 20. 10.")).toBeInTheDocument()
    expect(screen.getByText(/Změny platí až po „Uložit změny“/)).toBeInTheDocument()

    await user.clear(comment)
    // an example while it is empty (Figma C-03n)
    expect(comment).toHaveAttribute("placeholder", expect.stringMatching(/^např\. /))
    await user.click(screen.getByRole("button", { name: "Uložit změny" }))

    expect(api.put).toHaveBeenCalledWith("events/e1/rating", {
      json: { eventStars: 5, organizerStars: 4, comment: null },
    })
  })

  it("an event of a group: the organizer stars go to the group, and the page says so", async () => {
    answer = { ...fresh, event: { ...event, group: { id: "g1", name: "Volejbal Letná" } } }
    await renderPage()

    expect(await screen.findByText("Volejbal Letná · skupina")).toBeInTheDocument()
    expect(
      screen.getByText(/U akce skupiny se hodnocení organizátora počítá skupině\.$/),
    ).toBeInTheDocument()
  })

  it("says the rating is not anonymous, with who sees it (QA-A426)", async () => {
    await renderPage()
    expect(
      await screen.findByText(/Organizátor uvidí tvé jméno, hvězdičky i komentář\./),
    ).toBeInTheDocument()
  })

  it("for a group's event the group's admins see it too (QA-A426)", async () => {
    answer = { ...fresh, event: { ...event, group: { id: "g1", name: "Volejbal Letná" } } }
    await renderPage()
    expect(
      await screen.findByText(/Organizátor a správci skupiny uvidí tvé jméno/),
    ).toBeInTheDocument()
  })

  it("a refusal from the server keeps the stars and says why", async () => {
    const user = userEvent.setup()
    api.put.mockReturnValue({
      json: () =>
        Promise.reject(
          new FakeHTTPError(409, {
            code: "RATING_WINDOW_CLOSED",
            message: "Hodnotit šlo jen 14 dní po akci.",
          }),
        ),
    })
    await renderPage()

    const event = await screen.findByRole("radiogroup", { name: "Jak se akce povedla?" })
    await user.click(within(event).getByRole("radio", { name: "3 z 5 hvězd" }))
    const organizer = screen.getByRole("radiogroup", { name: "Jak hodnotíš organizátora?" })
    await user.click(within(organizer).getByRole("radio", { name: "3 z 5 hvězd" }))
    await user.click(screen.getByRole("button", { name: "Odeslat hodnocení" }))

    expect(toast.error).toHaveBeenCalledWith("Hodnotit šlo jen 14 dní po akci.")
  })

  it.each([
    ["EVENT_NOT_ENDED", "Hodnotit půjde, až akce skončí", "Pak na to budeš mít 14 dní."],
    ["EVENT_NOT_PUBLISHED", "Akce je zrušená", "Zrušenou akci hodnotit nejde."],
    ["EVENT_NOT_HELD", "Akce se nekonala", "Nesešlo se dost lidí, takže hodnotit nejde."],
    ["RATING_DELETED", "Hodnocení odstranil správce", "Znovu ho dát nejde."],
  ])("%s: no form, why not, and a way on", async (refusal, title, body) => {
    answer = { ...fresh, refusal }
    await renderPage()

    expect(await screen.findByText(title)).toBeInTheDocument()
    expect(screen.getByText(body)).toBeInTheDocument()
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Najdi další akci" })).toHaveAttribute("href", "/akce")
  })

  it("before the event ends, no past event's card: below its minimum it may still fill up (review #322)", async () => {
    answer = {
      ...fresh,
      event: { ...event, approvedCount: 2, minParticipants: 4 },
      refusal: "EVENT_NOT_ENDED",
    }
    await renderPage()

    expect(await screen.findByText("Hodnotit půjde, až akce skončí")).toBeInTheDocument()
    expect(screen.queryByText("Nekonalo se")).not.toBeInTheDocument()
    expect(screen.queryByText(/Do minima/)).not.toBeInTheDocument()
  })

  it("after the window, the rating given stays to read", async () => {
    answer = { ...given, refusal: "RATING_WINDOW_CLOSED" }
    await renderPage()

    expect(await screen.findByText("Hodnotit už nejde")).toBeInTheDocument()
    expect(
      screen.getByText(
        "Hodnotit šlo jen 14 dní po akci. Tvoje hodnocení: akce ★ 5, organizátor ★ 4.",
      ),
    ).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /hodnocení|změny/ })).not.toBeInTheDocument()
  })

  // #370: the 403 alone didn't say which event it was
  it("someone who wasn't there sees the event's card and its name in the band", async () => {
    answer = new FakeHTTPError(403, {
      code: "NOT_PARTICIPANT",
      message: "Hodnotit může jen ten, kdo byl na akci přihlášený.",
    })
    detailAnswer = JSON.parse(
      JSON.stringify(
        anEventDetail({
          id: "e1",
          title: event.title,
          startsAt: new Date(event.startsAt),
          endsAt: new Date(event.endsAt),
          address: event.address,
          locality: event.locality,
          approvedCount: 5,
          participants: null,
        }),
      ),
    )
    await renderPage()

    expect(
      await screen.findByRole("heading", { level: 3, name: "Volejbal na Letné" }),
    ).toBeInTheDocument()
    expect(screen.getByText(/^Volejbal na Letné · Po 19\. 10\. · /)).toBeInTheDocument()
    expect(screen.getByText("Tuhle akci hodnotit nemůžeš")).toBeInTheDocument()
  })

  it("someone who wasn't there (403) is told so in the API's words", async () => {
    answer = new FakeHTTPError(403, {
      code: "NOT_PARTICIPANT",
      message: "Hodnotit může jen ten, kdo byl na akci přihlášený.",
    })
    await renderPage()

    expect(await screen.findByText("Tuhle akci hodnotit nemůžeš")).toBeInTheDocument()
    expect(
      screen.getByText(/^Hodnotit může jen ten, kdo byl na akci přihlášený\./),
    ).toBeInTheDocument()
  })

  it("the organizer (403 OWN_EVENT) is sent on to their own page (review #313, #322)", async () => {
    // a link from elsewhere: the management leads straight to /akce/:id/hodnoceni-ucastniku
    answer = new FakeHTTPError(403, {
      code: "OWN_EVENT",
      message: "Svou vlastní akci hodnotit nejde.",
    })
    const { router } = await renderPage()

    await vi.waitFor(() =>
      expect(router.state.location.pathname).toBe("/akce/e1/hodnoceni-ucastniku"),
    )
    // asked once, not retried; no error toast, no participant's form, no „Zkusit znovu“
    expect(api.get.mock.calls.filter(([path]) => path === "events/e1/rating")).toHaveLength(1)
    expect(toast.error).not.toHaveBeenCalled()
    expect(screen.queryByText("Jak se akce povedla?")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Zkusit znovu" })).not.toBeInTheDocument()
    expect(api.put).not.toHaveBeenCalled()
  })

  it("an unknown, hidden or deleted event (404) points to the events", async () => {
    answer = new FakeHTTPError(404, { message: "Akce neexistuje." })
    await renderPage()

    expect(await screen.findByText("Akce neexistuje")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Prohlédni si akce" })).toHaveAttribute("href", "/akce")
  })

  it("any other error can be tried again", async () => {
    const user = userEvent.setup()
    answer = new FakeHTTPError(500, { message: "Něco se pokazilo na naší straně. Zkus to znovu." })
    await renderPage()

    expect(
      await screen.findByText("Něco se pokazilo na naší straně. Zkus to znovu."),
    ).toBeInTheDocument()
    answer = fresh
    await user.click(screen.getByRole("button", { name: "Zkusit znovu" }))

    expect(await screen.findByRole("button", { name: "Odeslat hodnocení" })).toBeInTheDocument()
  })
})

/** The page as its route has it: saved, back where the user came from (#367). */
function RatePageReturning() {
  const returnAfterRating = useReturnAfterRating()
  return (
    <RateEventPage
      eventId="e1"
      viewerId="u-jakub"
      onSaved={() => {
        returnAfterRating()
        return Promise.resolve()
      }}
    />
  )
}

describe("leaving C-03 with an unsaved rating (#332)", () => {
  afterEach(() => window.history.replaceState(null, "", "/"))

  const question = () => screen.queryByRole("dialog", { name: "Odejít bez uložení?" })
  // the real browser's history: its back reaches the blocker as the app's does
  const renderReturning = async (previous: string | null) => {
    window.history.replaceState(null, "", previous ?? "/akce/e1/hodnoceni")
    const history = createBrowserHistory()
    if (previous) history.push("/akce/e1/hodnoceni")
    return renderWithRouter(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <RatePageReturning />
      </QueryClientProvider>,
      { history },
    )
  }
  const rate = async (user: ReturnType<typeof userEvent.setup>) => {
    const event = await screen.findByRole("radiogroup", { name: "Jak se akce povedla?" })
    await user.click(within(event).getByRole("radio", { name: "5 z 5 hvězd" }))
    const organizer = screen.getByRole("radiogroup", { name: "Jak hodnotíš organizátora?" })
    await user.click(within(organizer).getByRole("radio", { name: "4 z 5 hvězd" }))
  }

  it("nothing changed: the way back leaves without a question", async () => {
    const user = userEvent.setup()
    const { router } = await renderPage()
    await screen.findByRole("button", { name: "Odeslat hodnocení" })

    await user.click(screen.getByRole("link", { name: "Proběhlé akce" }))

    await waitFor(() => expect(router.state.location.pathname).toBe("/moje/akce"))
    expect(question()).not.toBeInTheDocument()
  })

  it("stars given, not saved: the way back asks; „Zůstat“ keeps the page and the stars", async () => {
    const user = userEvent.setup()
    const { router } = await renderPage()
    await rate(user)
    const start = router.state.location.pathname

    await user.click(screen.getByRole("link", { name: "Proběhlé akce" }))

    const dialog = await screen.findByRole("dialog", { name: "Odejít bez uložení?" })
    expect(dialog).toHaveTextContent("Neuložené hodnocení se ztratí.")
    await user.click(within(dialog).getByRole("button", { name: "Zůstat" }))
    await waitFor(() => expect(question()).not.toBeInTheDocument())
    expect(router.state.location.pathname).toBe(start)
    const event = screen.getByRole("radiogroup", { name: "Jak se akce povedla?" })
    expect(within(event).getByRole("radio", { name: "5 z 5 hvězd" })).toBeChecked()

    await user.click(screen.getByRole("link", { name: "Proběhlé akce" }))
    await user.click(await screen.findByRole("button", { name: "Odejít" }))
    await waitFor(() => expect(router.state.location.pathname).toBe("/moje/akce"))
    expect(api.put).not.toHaveBeenCalled()
  })

  it("saved: back where the user came from, without a question", async () => {
    const user = userEvent.setup()
    api.put.mockReturnValue(asJson(given))
    const { router } = await renderReturning("/akce/e1")
    await rate(user)

    await user.click(screen.getByRole("button", { name: "Odeslat hodnocení" }))

    await waitFor(() => expect(router.state.location.pathname).toBe("/akce/e1"))
    expect(question()).not.toBeInTheDocument()
  })

  it("saved, opened from the e-mail: Proběhlé, without a question", async () => {
    const user = userEvent.setup()
    api.put.mockReturnValue(asJson(given))
    const { router } = await renderReturning(null)
    await rate(user)

    await user.click(screen.getByRole("button", { name: "Odeslat hodnocení" }))

    await waitFor(() => expect(router.state.location.href).toBe("/moje/akce?tab=probehle"))
    expect(question()).not.toBeInTheDocument()
  })

  it("while saving: no question, the rating is on its way", async () => {
    const user = userEvent.setup()
    api.put.mockReturnValue({ json: () => new Promise<never>(() => undefined) })
    const { router } = await renderPage()
    await rate(user)

    await user.click(screen.getByRole("button", { name: "Odeslat hodnocení" }))
    await user.click(screen.getByRole("link", { name: "Proběhlé akce" }))

    await waitFor(() => expect(router.state.location.pathname).toBe("/moje/akce"))
    expect(question()).not.toBeInTheDocument()
  })
})
