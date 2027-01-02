import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { router } from "@/app/router"
import { authKeys } from "@/lib/auth-keys"

import { authClient } from "@/features/auth/lib/auth-client"
import { publicUserKeys } from "@/features/users/api/publicProfile"

const { toast } = vi.hoisted(() => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("sonner", async (load) => ({ ...(await load<object>()), toast }))
vi.mock("@/features/auth/lib/auth-client", () => ({ authClient: { getSession: vi.fn() } }))

const empty = { average: null, count: 0 }
const petra = {
  id: "petra",
  nickname: "PetraN",
  fullName: null,
  interests: [{ id: "run", name: "Běh" }],
  participantSummary: empty,
  organizerSummary: empty,
  eventSummary: empty,
  participantRatings: [],
  organizedEvents: [],
  organizingEvents: [],
  upcomingEvents: null,
  bio: null,
  photoKey: null,
  pastEvents: null,
  mutualFriendsCount: 2,
  sharedEventsCount: 1,
}
const member = {
  id: "me",
  email: "me@example.com",
  name: "Jana Králová",
  nickname: "JanaK",
  emailVerified: true,
  ageConfirmedAt: "2026-01-01T00:00:00.000Z",
  onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
}
const ownProfile = {
  id: "me",
  name: "Jana Králová",
  firstName: "Jana",
  lastName: "Králová",
  nickname: "JanaK",
  email: "me@example.com",
  emailVerified: true,
  hasPassword: true,
  bio: null,
  photoKey: null,
  visibility: { photo: "everyone", bio: "everyone", pastEvents: "everyone" },
  homeLocality: null,
  interests: [{ id: "run", name: "Běh" }],
  partnerDiscoverable: true,
}

const reply = (body: unknown, status = 200) =>
  Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    }),
  )

let friendship: string
let isOwnProfileBroken: boolean
let isAnswerHeld: boolean
let refusal: string | null
const sent: string[] = []
const fetchMock = vi.fn(async (input: Request | string) => {
  const url = typeof input === "string" ? input : input.url
  const method = typeof input === "string" ? "GET" : input.method
  if (url.includes("/friends/petra")) {
    sent.push(`${method} ${url.slice(url.indexOf("/friends/petra"))}`)
    if (isAnswerHeld) return new Promise<Response>(() => undefined)
    if (refusal) return reply({ message: refusal }, 409)
    friendship = method === "PATCH" ? "none" : "friends"
    return reply({ state: friendship })
  }
  if (url.endsWith("/users/petra")) {
    return reply({ ...petra, friendship, upcomingEvents: friendship === "friends" ? [] : null })
  }
  if (url.endsWith("/users/karel")) {
    return reply({ ...petra, id: "karel", nickname: "KarelN", friendship: "incoming" })
  }
  if (url.endsWith("/me/profile")) return isOwnProfileBroken ? reply({}, 500) : reply(ownProfile)
  return reply([])
})

async function openProfile() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  queryClient.setQueryData(authKeys.session(), { user: member })
  vi.mocked(authClient.getSession).mockResolvedValue({
    data: { user: member, session: {} },
    error: null,
  })
  const app = createRouter({
    ...router.options,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: ["/uzivatele/petra"] }),
  })
  await app.load()
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={app} />
    </QueryClientProvider>,
  )
  return { app, queryClient }
}

async function open() {
  await openProfile()
  return screen.findByRole("region", { name: /^PetraN si tě chce přidat do\spřátel$/ })
}
const band = () => screen.getByRole("heading", { level: 1, name: "PetraN" }).closest(".on-hero")!

describe("a friendship request on the profile of who sent it", () => {
  beforeEach(() => {
    friendship = "incoming"
    refusal = null
    isOwnProfileBroken = false
    isAnswerHeld = false
    sent.length = 0
    vi.stubGlobal("fetch", fetchMock)
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it("is a card on top of every tab; the band has no friendship and nothing in common", async () => {
    await open()

    for (const tab of ["O mně", "Akce", "Hodnocení"]) {
      await userEvent.click(screen.getByRole("tab", { name: tab }))
      const card = screen.getByRole("region", { name: /^PetraN si tě chce přidat do\spřátel$/ })
      expect(within(card).getByRole("list", { name: "Oba vás baví" })).toHaveTextContent("Běh")
      expect(screen.getByRole("button", { name: "Nahlásit uživatele" })).toBeInTheDocument()
    }
    expect(within(band() as HTMLElement).queryByText(/společn/i)).not.toBeInTheDocument()
    expect(
      within(band() as HTMLElement).queryByRole("button", { name: /přátel/i }),
    ).not.toBeInTheDocument()
  })

  it("accepted from the keyboard: the card leaves and the focus goes to the friendship's icon", async () => {
    const card = await open()

    within(card).getByRole("button", { name: "Přijmout" }).focus()
    await userEvent.keyboard("{Enter}")

    const icon = await screen.findByRole("button", { name: "Přátelé – možnosti" })
    await waitFor(() => expect(icon).toHaveFocus())
    expect(card).not.toBeInTheDocument()
    expect(sent).toEqual(["POST /friends/petra?intent=accept"])
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("PetraN je teď mezi přáteli."))
    // what we have in common is back in the band
    expect(screen.getByText("2 společní přátelé · Společně na 1 akci")).toBeInTheDocument()
  })

  it("refused at once, without a question", async () => {
    const card = await open()

    await userEvent.click(within(card).getByRole("button", { name: "Odmítnout" }))

    const icon = await screen.findByRole("button", { name: "Přidat do přátel" })
    await waitFor(() => expect(icon).toHaveFocus())
    expect(sent).toEqual(["PATCH /friends/petra"])
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Žádost odmítnuta."))
  })

  it("when it fails, the toast says why, and the card and the focus stay", async () => {
    refusal = "Žádost už neplatí."
    const card = await open()
    const accept = within(card).getByRole("button", { name: "Přijmout" })

    await userEvent.click(accept)

    await waitFor(() => expect(toast.error).toHaveBeenCalledOnce())
    expect(accept).toBeInTheDocument()
    expect(accept).toHaveFocus()
  })

  it("can be decided even when my own profile didn't load, only without the shared interests", async () => {
    isOwnProfileBroken = true
    const card = await open()

    expect(within(card).getByRole("button", { name: "Přijmout" })).toBeInTheDocument()
    expect(within(card).queryByText("Oba vás baví")).not.toBeInTheDocument()
  })

  it("coming while I look at the profile, it leaves the open tab as it is", async () => {
    friendship = "none"
    const { queryClient } = await openProfile()
    await userEvent.click(await screen.findByRole("tab", { name: "Hodnocení" }))
    const panel = screen.getByRole("tabpanel", { name: "Hodnocení" })

    friendship = "incoming"
    await queryClient.invalidateQueries({ queryKey: publicUserKeys.all() })

    expect(
      await screen.findByRole("region", { name: /^PetraN si tě chce přidat do\spřátel$/ }),
    ).toBeInTheDocument()
    expect(panel).toBeInTheDocument()
  })

  it("a decision on its way doesn't follow me to another person's request", async () => {
    isAnswerHeld = true
    const { app } = await openProfile()
    await userEvent.click(await screen.findByRole("button", { name: "Přijmout" }))
    expect(screen.getByRole("button", { name: "Přijmout" })).toHaveAttribute(
      "aria-disabled",
      "true",
    )

    await app.navigate({ to: "/uzivatele/$userId", params: { userId: "karel" } })

    await screen.findByRole("region", { name: /^KarelN si tě chce přidat do\spřátel$/ })
    expect(screen.getByRole("button", { name: "Přijmout" })).not.toHaveAttribute(
      "aria-disabled",
      "true",
    )
  })
})
