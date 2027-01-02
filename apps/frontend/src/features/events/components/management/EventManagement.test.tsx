import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { api } from "@/lib/api-client"
import type * as ApiClient from "@/lib/api-client"
import type { Person } from "@/lib/person"
import { renderWithRouter } from "@/test/renderWithRouter"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import { anEventDetail } from "@/features/events/test/anEvent"

import { EventManagement, OrganizerAction, useEventManagement } from "./EventManagement"

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClient>()),
  api: { get: vi.fn(), post: vi.fn() },
}))
const get = vi.mocked(api.get)

// what the API sends: dates as ISO strings
const asJson = (body: unknown) =>
  ({ json: () => Promise.resolve(JSON.parse(JSON.stringify(body))) }) as never

// the fixture starts Fri 23. 10. 2026 17:30 Prague time
const now = new Date("2026-10-20T08:00:00.000Z")
const organizer = "u1"

type Lists = { participants: Person[]; requests?: unknown[] }

const answer = (lists: Lists) =>
  get.mockImplementation(((path: string) => {
    if (path === "events/e1/participants") return asJson({ requests: [], ...lists })
    if (path.startsWith("events/e1/messages")) return asJson({ messages: [], total: 0 })
    throw new Error(`unexpected ${path}`)
  }) as never)

/** The detail page's wiring: the state once, the section and the action from it. */
function OrganizerParts({
  event,
  viewerId,
  hasPromotionOffer,
}: {
  event: EventDetail
  viewerId: string | null
  hasPromotionOffer?: boolean
}) {
  const state = useEventManagement(event.id, event, viewerId, now)
  if (!state.isManaging || !viewerId) return <p>Bez správy</p>
  return (
    <>
      <OrganizerAction
        event={event}
        viewerId={viewerId}
        state={state}
        isQuiet={hasPromotionOffer}
      />
      <EventManagement
        event={event}
        viewerId={viewerId}
        state={state}
        isShareStepHidden={hasPromotionOffer}
        now={now}
      />
    </>
  )
}

const renderParts = (
  event: EventDetail,
  viewerId: string | null = organizer,
  url = "/akce/e1",
  hasPromotionOffer = false,
) =>
  renderWithRouter(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: 0 } } })}>
      <OrganizerParts
        event={event}
        viewerId={viewerId}
        hasPromotionOffer={hasPromotionOffer}
      />
    </QueryClientProvider>,
    { url },
  )

describe("the organizer's part of the detail (#557)", () => {
  beforeEach(() => {
    get.mockReset()
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
  })
  afterEach(() => vi.unstubAllGlobals())

  it("someone else gets none of it, and the lists aren't even asked for", async () => {
    await renderParts(anEventDetail({ canManage: false }), "u9")

    expect(screen.getByText("Bez správy")).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Správa akce" })).toBeNull()
    expect(get).not.toHaveBeenCalled()
  })

  it("the organizer: a section of its own, said to be just theirs", async () => {
    answer({ participants: [{ id: "u2", nickname: "Jana Svobodová", fullName: null }] })
    await renderParts(anEventDetail({ canManage: true }))

    const heading = screen.getByRole("heading", { name: "Správa akce" })
    expect(heading.closest("section")).toHaveAttribute("id", "sprava")
    expect(
      screen.getByText("Jen pro pořadatele: tuhle část vidíš jen ty, ostatní ne."),
    ).toBeInTheDocument()
    expect(await screen.findByText("Jana Svobodová")).toBeInTheDocument()
    expect(document.getElementById("ucastnici")).not.toBeNull()
  })

  it("a group admin is told the other admins see it too", async () => {
    answer({ participants: [] })
    await renderParts(
      anEventDetail({ canManage: true, group: { id: "g1", name: "Deskovkáři" } }),
      "u9",
    )

    expect(
      screen.getByText(
        "Jen pro pořadatele: tuhle část vidíš ty a další správci skupiny, ostatní ne.",
      ),
    ).toBeInTheDocument()
  })

  it("waiting requests come first: the sentence, the action leads down to them", async () => {
    answer({
      participants: [{ id: "u2", nickname: "Jana Svobodová", fullName: null }],
      requests: [
        {
          id: "u7",
          nickname: "Karel Novák",
          fullName: null,
          requestedAt: now,
          message: "Beru i míč.",
        },
        { id: "u8", nickname: "Eva Malá", fullName: null, requestedAt: now, message: null },
      ],
    })
    await renderParts(anEventDetail({ canManage: true, approvalMode: "approval" }))

    expect(await screen.findByText("2 žádosti čekají na tvoje rozhodnutí.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Vyřídit žádosti (2)" })).toBeInTheDocument()
    expect(screen.getByText("Karel Novák")).toBeInTheDocument()
    expect(screen.getByText(/Beru i míč\./)).toBeInTheDocument()
    expect(document.getElementById("zadosti")).not.toBeNull()
  })

  it("under the minimum: share the link", async () => {
    answer({ participants: [{ id: "u2", nickname: "Jana Svobodová", fullName: null }] })
    await renderParts(anEventDetail({ canManage: true, approvedCount: 1, missingToMin: 3 }))

    expect(screen.getByText("Do minima chybí 3. Pošli odkaz partě.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Sdílet odkaz" })).toBeInTheDocument()
  })

  it("under the minimum beside „Promovat akci“: sharing is outlined, the sentence isn't repeated", async () => {
    answer({ participants: [{ id: "u2", nickname: "Jana Svobodová", fullName: null }] })
    await renderParts(
      anEventDetail({ canManage: true, approvedCount: 1, missingToMin: 3 }),
      organizer,
      "/akce/e1",
      true,
    )

    expect(screen.getByRole("button", { name: "Sdílet odkaz" })).toHaveAttribute(
      "data-variant",
      "outline",
    )
    expect(screen.queryByText(/Pošli odkaz partě/)).not.toBeInTheDocument()
  })

  it("nobody in yet: what comes next instead of an empty list", async () => {
    answer({ participants: [] })
    await renderParts(anEventDetail({ canManage: true, approvedCount: 0, missingToMin: 4 }))

    expect(await screen.findByText("Až se někdo přihlásí, uvidíš ho tady.")).toBeInTheDocument()
    expect(screen.getByText(/Sdílej odkaz – v chatu party/)).toBeInTheDocument()
  })

  it("full and happening: write to who is coming", async () => {
    answer({
      participants: [
        { id: "u2", nickname: "Jana Svobodová", fullName: null },
        { id: "u3", nickname: "Tomáš Dvořák", fullName: null },
      ],
    })
    await renderParts(
      anEventDetail({ canManage: true, isFull: true, freeSpots: 0, maxParticipants: 4 }),
    )

    expect(
      await screen.findByText("Akce se koná. Napiš účastníkům, co si vzít a kde se sejdete."),
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Napsat účastníkům/ })).toBeInTheDocument()
  })

  it("today's messages used up: writing isn't the next step, sharing is (QA-A181)", async () => {
    get.mockImplementation(((path: string) => {
      if (path === "events/e1/participants") {
        return asJson({
          requests: [],
          participants: [{ id: "u2", nickname: "Jana Svobodová", fullName: null }],
        })
      }
      if (path.startsWith("events/e1/messages")) {
        return asJson({ messages: [], total: 0, remainingToday: 0 })
      }
      throw new Error(`unexpected ${path}`)
    }) as never)
    await renderParts(anEventDetail({ canManage: true, maxParticipants: 8 }))

    expect(
      await screen.findByText("Akce se koná a místa ještě jsou. Pošli odkaz dál."),
    ).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Napsat účastníkům/ })).toBeNull()
  })

  it("cancelled: who was coming, read-only — no step, no requests", async () => {
    answer({ participants: [{ id: "u2", nickname: "Jana Svobodová", fullName: null }] })
    await renderParts(
      anEventDetail({ canManage: true, approvalMode: "approval", status: "cancelled" }),
    )

    expect(await screen.findByText("Jana Svobodová")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Vyřídit žádosti/ })).toBeNull()
    expect(screen.queryByRole("button", { name: "Sdílet odkaz" })).toBeNull()
    expect(document.getElementById("zadosti")).toBeNull()
  })

  it("an old link's anchor scrolls to its list once it's there", async () => {
    answer({ participants: [{ id: "u2", nickname: "Jana Svobodová", fullName: null }] })
    const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView")
    await renderParts(anEventDetail({ canManage: true }), organizer, "/akce/e1#ucastnici")

    expect(scrollIntoView).toHaveBeenCalled()
    expect(scrollIntoView.mock.contexts.at(-1)).toBe(document.getElementById("ucastnici"))
  })

  const twoRequests = {
    participants: [{ id: "u2", nickname: "Jana Svobodová", fullName: null }],
    requests: [
      { id: "u7", nickname: "Karel Novák", fullName: null, requestedAt: now, message: null },
      { id: "u8", nickname: "Eva Malá", fullName: null, requestedAt: now, message: null },
    ],
  }

  it("„Vyřídit žádosti“ opens the requests on a phone, every tap, without a history entry (QA-A285, QA-A286)", async () => {
    answer(twoRequests)
    const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView")
    const { router } = await renderParts(
      anEventDetail({ canManage: true, approvalMode: "approval" }),
      organizer,
      "/akce/e1#zadosti",
    )
    const length = router.history.length

    await userEvent.click(await screen.findByRole("tab", { name: "Účastníci (1)" }))
    expect(screen.getByRole("tab", { name: "Účastníci (1)" })).toHaveAttribute(
      "aria-selected",
      "true",
    )
    await userEvent.click(screen.getByRole("button", { name: "Vyřídit žádosti (2)" }))

    expect(screen.getByRole("tab", { name: "Žádosti (2)" })).toHaveAttribute(
      "aria-selected",
      "true",
    )
    await vi.waitFor(() =>
      expect(scrollIntoView.mock.contexts.at(-1)).toBe(document.getElementById("zadosti")),
    )
    expect(router.history.length).toBe(length)
    expect(router.state.location.hash).toBe("zadosti")
  })

  it("requests waited when the page opened: the part keeps its place once they are decided", async () => {
    answer(twoRequests)
    const client = new QueryClient({ defaultOptions: { queries: { retry: 0 } } })
    const event = anEventDetail({ canManage: true, approvalMode: "approval" })
    const { result } = renderHook(() => useEventManagement("e1", event, organizer, now), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    })
    expect(result.current.isFirst).toBe(false)
    await waitFor(() => expect(result.current.isFirst).toBe(true))

    answer({ participants: twoRequests.participants, requests: [] })
    await act(() => client.invalidateQueries())
    await waitFor(() => expect(result.current.participants.requests).toHaveLength(0))
    expect(result.current.isFirst).toBe(true)
  })

  it.each([
    ["cancelled", { status: "cancelled" as const }],
    ["started", { startsAt: new Date("2026-10-19T08:00:00.000Z") }],
  ])(
    "a request left at a %s event can't be decided, so the part doesn't come first",
    async (_, patch) => {
      answer({
        participants: [],
        requests: [
          { id: "u7", nickname: "Karel Novák", fullName: null, requestedAt: now, message: null },
        ],
      })
      const client = new QueryClient()
      const event = anEventDetail({ canManage: true, approvalMode: "approval", ...patch })
      const { result } = renderHook(() => useEventManagement(event.id, event, organizer, now), {
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      })

      await waitFor(() => expect(result.current.participants.requests).toHaveLength(1))
      expect(result.current.isFirst).toBe(false)
    },
  )

  it("nothing waiting but people coming: the participants open first, not an empty tab (QA-A287)", async () => {
    answer({
      participants: [{ id: "u2", nickname: "Jana Svobodová", fullName: null }],
      requests: [],
    })
    await renderParts(anEventDetail({ canManage: true, approvalMode: "approval" }))

    expect(await screen.findByRole("tab", { name: "Účastníci (1)" })).toHaveAttribute(
      "aria-selected",
      "true",
    )
  })
})
