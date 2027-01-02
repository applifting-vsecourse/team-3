import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { router } from "@/app/router"
import { authKeys } from "@/lib/auth-keys"

import { anEventDetail } from "@/features/events/test/anEvent"
import type * as MembersOnlyLock from "@/features/premium/hooks/useIsMembersOnlyLocked"

// the paid plan is off in tests (vitest.config.ts): the tests of #354 switch it on for the lock
const premium = vi.hoisted(() => ({ isEnabled: false }))
vi.mock("@/features/premium/hooks/useIsMembersOnlyLocked", async (importOriginal) => {
  const actual = await importOriginal<typeof MembersOnlyLock>()
  return {
    useIsMembersOnlyLocked: (viewerId: string | undefined) =>
      actual.useIsMembersOnlyLocked(viewerId, premium.isEnabled),
  }
})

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
  nickname: "Petra Nováková",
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
  admins: [{ id: "u1", nickname: "Petra N.", fullName: "Petra Nováková" }],
  viewerMembership: { role: "admin", status: "active" },
})
const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } })

/** An answer of the test's API made from the request, instead of a body sent as JSON. */
type Handler = (request: Request) => Response | Promise<Response>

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
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const request = input instanceof Request ? input : new Request(String(input), init)
      const href = request.url
      if (/\/localities(\?|$)/.test(href)) return Promise.resolve(json(localities))
      if (href.includes("geo/locality")) return Promise.resolve(json(defaultLocality))
      const path = new URL(href).pathname
      const answer = Object.entries(api).find(([end]) => path.endsWith(end))
      if (answer) {
        const [, body] = answer
        return Promise.resolve(typeof body === "function" ? (body as Handler)(request) : json(body))
      }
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
  premium.isEnabled = false
})

/** GET /api/premium/me of a user on `plan`, with `left` free members-only events. */
const planOf = (plan: "free" | "plus", left = 0) => ({
  plan,
  plusValidUntil: null,
  toppings: { fromPlan: 0, starter: 0, purchased: 0, total: 0, refillsAt: null },
  promotions: { fromPlan: 0, starter: 0, purchased: 0, total: 0, refillsAt: null },
  starterMembersOnlyLeft: left,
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
  const groupEvent = anEventDetail({
    canManage: true,
    group: { id: "g1", name: "Tandem Praha" },
    visibility: "members",
  })
  const groupOf = (overrides: object) => ({
    id: "g1",
    name: "Tandem Praha",
    type: "public",
    activity: groupEvent.activity,
    locality: groupEvent.locality,
    memberCount: 5,
    description: null,
    status: "active",
    admins: [],
    viewerMembership: { role: "admin", status: "active" },
    ...overrides,
  })

  /** The term the copy leaves empty: a day next month, at 18:00. */
  async function pickTerm() {
    const ui = userEvent.setup()
    await ui.click(await screen.findByRole("button", { name: /^Datum/ }))
    const calendar = await screen.findByRole("dialog")
    await ui.click(within(calendar).getByRole("button", { name: /další|next/i }))
    await ui.click(within(calendar).getAllByRole("button", { name: /15/ })[0]!)
    await ui.type(screen.getByLabelText("Začátek *"), "18:00")
    await ui.tab()
    return ui
  }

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
    await renderNewEvent(undefined, {
      url: "/akce/nova?z=e1",
      api: {
        "/events/e1": groupEvent,
        "/groups/g1": groupOf({ viewerMembership: { role: "member", status: "active" } }),
      },
    })

    expect(
      await screen.findByText(
        /Skupinu Tandem Praha už nespravuješ, kopie bude tvoje vlastní, veřejná akce/,
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Nová akce" })).toBeInTheDocument()
  })

  it("copies only an event the viewer manages", async () => {
    await copyOf(anEventDetail({ canManage: false }))

    expect(
      await screen.findByText("Zkopírovat jde jen akci, kterou spravuješ. Formulář je prázdný."),
    ).toBeInTheDocument()
    expect(screen.getByRole("textbox", { name: /Název akce/ })).toHaveValue("")
  })

  // review #539: an inactive group is not „you no longer run it“
  it("a group's event of a group no longer active becomes one's own, and says why", async () => {
    await renderNewEvent(undefined, {
      url: "/akce/nova?z=e1",
      api: { "/events/e1": groupEvent, "/groups/g1": groupOf({ status: "inactive" }) },
    })

    expect(
      await screen.findByText(
        /Skupina Tandem Praha už není aktivní, kopie bude tvoje vlastní, veřejná akce/,
      ),
    ).toBeInTheDocument()
  })

  it("a group's event the viewer still runs is copied on the group's form, who sees it too", async () => {
    await renderNewEvent(undefined, {
      url: "/akce/nova?z=e1",
      api: { "/events/e1": groupEvent, "/groups/g1": groupOf({}) },
    })

    expect(await screen.findByRole("heading", { name: "Nová akce skupiny" })).toBeInTheDocument()
    expect(
      await screen.findByText("Kopie akce „Language exchange: CZ/EN/ES“. Vyber nový termín."),
    ).toBeInTheDocument()
    expect(screen.getByRole("textbox", { name: /Název akce/ })).toHaveValue(
      "Language exchange: CZ/EN/ES",
    )
    expect(screen.getByRole("radio", { name: /Jen pro členy skupiny/ })).toBeChecked()
  })

  // review #707: the copy kept members-only, which Free can't publish
  it("without Plus a members-only event's copy starts public, and says so (#354)", async () => {
    premium.isEnabled = true
    await renderNewEvent(undefined, {
      url: "/skupiny/g1/akce/nova?z=e1",
      api: { "/events/e1": groupEvent, "/groups/g1": groupOf({}), "/premium/me": planOf("free") },
    })

    expect(
      await screen.findByText(
        "Kopie akce „Language exchange: CZ/EN/ES“. Vyber nový termín. Akce jen pro členy zdarma už máš založené, další jde s tarifem Plus. Kopie bude veřejná.",
      ),
    ).toBeInTheDocument()
    expect(await screen.findByRole("radio", { name: /Veřejná/ })).toBeChecked()
    expect(screen.getByRole("radio", { name: /Jen pro členy skupiny · Plus/ })).not.toBeChecked()
  })

  it("with free ones left the copy stays members-only and nothing says it will be public", async () => {
    premium.isEnabled = true
    await renderNewEvent(undefined, {
      url: "/skupiny/g1/akce/nova?z=e1",
      api: {
        "/events/e1": groupEvent,
        "/groups/g1": groupOf({}),
        "/premium/me": planOf("free", 1),
      },
    })

    expect(await screen.findByRole("radio", { name: /Jen pro členy skupiny/ })).toBeChecked()
    expect(
      screen.getByText(
        "Zbývá ti poslední akce jen pro členy zdarma. Další pak založíš s tarifem Plus.",
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText(/Kopie bude veřejná/)).not.toBeInTheDocument()
  })

  it.each([true, false])(
    "an expired Plus needs confirmation and keeps the draft (recruiting paused: %s)",
    async (isRecruitingPaused) => {
      premium.isEnabled = true
      const requests: Record<string, unknown>[] = []
      const plus = { ...planOf("plus", 3), plusValidUntil: "2099-01-01T00:00:00.000Z" }
      await renderNewEvent(undefined, {
        url: "/skupiny/g1/akce/nova?z=e1",
        api: {
          "/events/e1": { ...groupEvent, visibility: "public" },
          "/groups/g1": groupOf({ recruitingPaused: isRecruitingPaused }),
          "/premium/me": () => json(requests.length ? planOf("free", 3) : plus),
          "/events": async (request: Request) => {
            if (request.method !== "POST") return json([])
            requests.push((await request.json()) as Record<string, unknown>)
            if (requests.length === 1) {
              return new Response(
                JSON.stringify({
                  code: "CREDIT_SOURCE_CHANGED",
                  message: "Tarif Plus už není aktivní.",
                }),
                { status: 409, headers: { "content-type": "application/json" } },
              )
            }
            return json({ ...groupEvent, id: "e2", shareUrl: "/akce/e2" })
          },
        },
      })
      const members = await screen.findByRole("radio", { name: /Jen pro členy skupiny/ })
      const ui = await pickTerm()
      if (!isRecruitingPaused) {
        expect(members).not.toBeChecked()
        await ui.click(members)
      }
      expect(members).toBeChecked()
      const publish = () => screen.getByRole("button", { name: "Zveřejnit akci" })
      await ui.click(publish())
      expect(await screen.findByText(/využiješ 1 akci zdarma/)).toBeInTheDocument()
      expect(requests).toHaveLength(1)
      expect(requests[0]).toMatchObject({ visibility: "members", requirePlusForMembersOnly: true })
      expect(screen.getByRole("radio", { name: /Jen pro členy skupiny/ })).toBeChecked()
      expect(screen.getByLabelText("Začátek *")).toHaveValue("18:00")
      await ui.click(publish())
      await waitFor(() => expect(requests).toHaveLength(2))
      expect(requests[1]).toMatchObject({ visibility: "members", startsAt: requests[0]!.startsAt })
      expect(requests[1]).not.toHaveProperty("requirePlusForMembersOnly")
    },
  )

  it("an event the API refuses (404) is a refusal, not a failure", async () => {
    await renderNewEvent(undefined, {
      url: "/akce/nova?z=e1",
      api: {
        "/events/e1": () =>
          new Response(JSON.stringify({ message: "Akce nenalezena." }), {
            status: 404,
            headers: { "content-type": "application/json" },
          }),
      },
    })

    expect(
      await screen.findByText("Zkopírovat jde jen akci, kterou spravuješ. Formulář je prázdný."),
    ).toBeInTheDocument()
  })

  describe("with the old event's photo", () => {
    const withPhoto = anEventDetail({ canManage: true, imageKey: "k1.webp" })
    const created = { ...anEventDetail({ id: "e2", canManage: true }), shareUrl: "/akce/e2" }

    /** The copy of `withPhoto`; `photo` answers the photo's download. */
    async function copyWithPhoto(photo: () => Promise<Response>) {
      const posts: string[] = []
      await renderNewEvent(undefined, {
        url: "/akce/nova?z=e1",
        api: {
          "/events/e1": withPhoto,
          "/images/k1.webp": photo,
          "/events/e2/image": (request: Request) => {
            posts.push(`${request.method} image`)
            return json(created)
          },
          "/events": (request: Request) => {
            if (request.method !== "POST") return json([])
            posts.push("POST event")
            return json(created)
          },
        },
      })
      return posts
    }

    it("shows the photo the copy keeps", async () => {
      await copyWithPhoto(() => new Promise(() => undefined))

      await screen.findByRole("textbox", { name: /Název akce/ })
      expect(document.querySelector('img[src$="/images/k1.webp"]')).not.toBeNull()
    })

    it("a double click while the photo copies creates the event once", async () => {
      let sendPhoto!: (response: Response) => void
      const download = new Promise<Response>((resolve) => (sendPhoto = resolve))
      const posts = await copyWithPhoto(() => download)
      const ui = await pickTerm()

      const button = screen.getByRole("button", { name: "Zveřejnit akci" })
      await ui.dblClick(button)
      expect(button).toBeDisabled()
      sendPhoto(new Response(new Blob(["x"], { type: "image/webp" })))

      await waitFor(() => expect(posts).toEqual(["POST event", "PUT image"]))
    })

    it("a photo that failed to copy says so in a toast, the event is published", async () => {
      const posts = await copyWithPhoto(() => Promise.resolve(new Response(null, { status: 500 })))
      const ui = await pickTerm()

      await ui.click(screen.getByRole("button", { name: "Zveřejnit akci" }))

      expect(
        await screen.findByText(/Fotku z původní akce se nepodařilo zkopírovat/),
      ).toBeInTheDocument()
      expect(posts).toEqual(["POST event"])
    })

    // #521 × #534: the group's form has no `?z=`, the carried draft only shows the photo
    it("a copy switched to a group's form still uploads the photo it shows", async () => {
      const posts = await copyWithPhoto(() =>
        Promise.resolve(new Response(new Blob(["x"], { type: "image/webp" }))),
      )
      await screen.findByRole("textbox", { name: /Název akce/ })

      fireEvent.click(screen.getByRole("link", { name: "Florbal Letná" }))
      expect(await screen.findByRole("heading", { name: "Nová akce skupiny" })).toBeInTheDocument()
      await screen.findByRole("textbox", { name: /Název akce/ })
      expect(document.querySelector('img[src$="/images/k1.webp"]')).not.toBeNull()
      const ui = await pickTerm()
      await ui.click(screen.getByRole("button", { name: "Zveřejnit akci" }))

      await waitFor(() => expect(posts).toEqual(["POST event", "PUT image"]))
    })
  })

  describe("„Dát vědět lidem z minula“ (QA-A062)", () => {
    // over, and four people went besides the organizer who copies it
    const past = anEventDetail({
      canManage: true,
      imageKey: null,
      startsAt: new Date("2020-01-01T17:00:00.000Z"),
      endsAt: null,
    })
    const created = { ...anEventDetail({ id: "e2", canManage: true }), shareUrl: "/akce/e2" }
    const offer = () => screen.findByRole("checkbox", { name: "Dát vědět lidem z minula (4)" })

    /** The copy of `past`; returns the bodies of POST /api/events. */
    async function copyPast() {
      const bodies: Record<string, unknown>[] = []
      await renderNewEvent(undefined, {
        url: "/akce/nova?z=e1",
        api: {
          "/events/e1": past,
          "/events": async (request: Request) => {
            if (request.method !== "POST") return json([])
            bodies.push((await request.json()) as Record<string, unknown>)
            return json(created)
          },
        },
      })
      return bodies
    }

    it("on by default: the new event says whose people hear of it", async () => {
      const bodies = await copyPast()
      expect(await offer()).toBeChecked()

      const ui = await pickTerm()
      await ui.click(screen.getByRole("button", { name: "Zveřejnit akci" }))

      await waitFor(() => expect(bodies).toHaveLength(1))
      expect(bodies[0]).toMatchObject({ notifyPastOf: "e1" })
    })

    it("turned off, nobody hears of it", async () => {
      const bodies = await copyPast()
      const ui = await pickTerm()
      await ui.click(await offer())
      expect(await offer()).not.toBeChecked()

      await ui.click(screen.getByRole("button", { name: "Zveřejnit akci" }))

      await waitFor(() => expect(bodies).toHaveLength(1))
      expect(bodies[0]).not.toHaveProperty("notifyPastOf")
    })

    // #521 × #534: the group's form has no `?z=`, the copy comes only with the carried draft
    it("a copy switched to a group's form keeps the offer, as it was left", async () => {
      const bodies = await copyPast()
      await userEvent.click(await offer())

      fireEvent.click(screen.getByRole("link", { name: "Florbal Letná" }))
      expect(await screen.findByRole("heading", { name: "Nová akce skupiny" })).toBeInTheDocument()
      expect(await offer()).not.toBeChecked()
      const ui = await pickTerm()
      await ui.click(await offer())
      await ui.click(screen.getByRole("button", { name: "Zveřejnit akci" }))

      await waitFor(() => expect(bodies).toHaveLength(1))
      expect(bodies[0]).toMatchObject({ notifyPastOf: "e1" })
    })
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

// review #707: the form takes its starting values once, so it waits for the plan (#354)
describe("members-only without Plus", () => {
  beforeEach(() => {
    premium.isEnabled = true
  })

  it("the plan coming after the group: the form waits, a paused group's event starts public", async () => {
    let sendPlan!: (response: Response) => void
    const plan = new Promise<Response>((resolve) => (sendPlan = resolve))
    await renderNewEvent(undefined, {
      url: "/skupiny/g1/akce/nova",
      api: {
        "/groups/g1": { ...adminGroup("g1", "Florbal Letná"), recruitingPaused: true },
        "/premium/me": () => plan,
      },
    })

    expect(await screen.findByText("Pořádá ji skupina Florbal Letná.")).toBeInTheDocument()
    expect(screen.getByLabelText("Načítám")).toBeInTheDocument()
    expect(screen.queryByRole("textbox", { name: /Název akce/ })).not.toBeInTheDocument()

    sendPlan(json(planOf("free")))

    expect(await screen.findByRole("radio", { name: /Veřejná/ })).toBeChecked()
    expect(screen.getByRole("radio", { name: /Jen pro členy skupiny · Plus/ })).not.toBeChecked()
  })

  it("a past Plus expiry cannot make the default cost a free event", async () => {
    await renderNewEvent(undefined, {
      url: "/skupiny/g1/akce/nova",
      api: {
        "/groups/g1": { ...adminGroup("g1", "Florbal Letná"), recruitingPaused: true },
        "/premium/me": { ...planOf("plus", 3), plusValidUntil: "2020-01-01T00:00:00.000Z" },
      },
    })

    expect(await screen.findByRole("radio", { name: /Veřejná/ })).toBeChecked()
    expect(screen.getByRole("radio", { name: /Jen pro členy skupiny/ })).not.toBeChecked()
  })

  it("free ones left: a paused group's event still starts public, and says how many", async () => {
    await renderNewEvent(undefined, {
      url: "/skupiny/g1/akce/nova",
      api: {
        "/groups/g1": { ...adminGroup("g1", "Florbal Letná"), recruitingPaused: true },
        "/premium/me": planOf("free", 3),
      },
    })

    expect(await screen.findByRole("radio", { name: /Veřejná/ })).toBeChecked()
    expect(screen.getByText(/^Zbývají ti 3 akce jen pro členy zdarma\./)).toBeInTheDocument()
    expect(screen.queryByRole("radio", { name: /· Plus/ })).not.toBeInTheDocument()
  })
})
