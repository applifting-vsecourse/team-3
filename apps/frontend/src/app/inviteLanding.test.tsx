import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { router } from "@/app/router"
import { authKeys } from "@/lib/auth-keys"

import { authClient } from "@/features/auth/lib/auth-client"

vi.mock("@/features/auth/lib/auth-client", () => ({
  authClient: { getSession: vi.fn() },
}))

const CODE = "q3Zr1hXkE0bLw9yT2vNcAa"
const OTHER = "zzZr1hXkE0bLw9yT2vNcAa"
const empty = { average: null, count: 0 }
const tomas = {
  id: "u9",
  nickname: "Tomáš N.",
  fullName: null,
  interests: [{ id: "volejbal", name: "Volejbal" }],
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
  mutualFriendsCount: null,
  sharedEventsCount: null,
}
const member = {
  id: "me",
  email: "me@example.com",
  name: "Jana Nováková",
  nickname: "Jana Nováková",
  emailVerified: true,
  ageConfirmedAt: "2026-01-01T00:00:00.000Z",
  onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
}

const reply = (body: unknown, status = 200) =>
  Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    }),
  )

let isSignedIn = false
const fetchMock = vi.fn((input: Request | string) => {
  const url = typeof input === "string" ? input : input.url
  if (url.endsWith(`/invites/${CODE}`)) {
    return reply({
      id: "u9",
      nickname: "Tomáš Novák",
      interests: ["Volejbal"],
      upcomingEventsCount: 2,
    })
  }
  // someone else's link
  if (url.endsWith(`/invites/${OTHER}`)) {
    return reply({ id: "u1", nickname: "Petra", interests: [], upcomingEventsCount: 3 })
  }
  if (url.endsWith("/users/u9")) {
    return reply({ ...tomas, friendship: isSignedIn ? "none" : null })
  }
  return reply([])
})

const urls = () =>
  fetchMock.mock.calls.map(([input]) => (typeof input === "string" ? input : input.url))

async function open(path: string, isSignedInNow: boolean) {
  isSignedIn = isSignedInNow
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  queryClient.setQueryData(authKeys.session(), isSignedInNow ? { user: member } : null)
  vi.mocked(authClient.getSession).mockResolvedValue(
    isSignedInNow
      ? { data: { user: member, session: {} }, error: null }
      : { data: null, error: null },
  )
  const app = createRouter({
    ...router.options,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  await app.load()
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={app} />
    </QueryClientProvider>,
  )
  return app
}

describe("the invite's landing on the inviter's profile (#554)", () => {
  beforeEach(() => {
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
    localStorage.clear()
    fetchMock.mockClear()
  })

  it("a visitor from /pozvanka/{kód}: the profile with the blurred Kam jde and the way to sign up", async () => {
    const app = await open(`/pozvanka/${CODE}`, false)

    expect(app.state.location.pathname).toBe("/uzivatele/u9")
    expect(app.state.location.search).toEqual({ pozvanka: CODE })
    expect(
      await screen.findByText("Chceš vidět, na jaké akce Tomáš Novák chodí?"),
    ).toBeInTheDocument()
    expect(screen.getByRole("heading", { level: 1, name: "Tomáš N." })).toBeInTheDocument()
    expect(screen.getByTestId("invite-wall-placeholders")).toHaveAttribute("aria-hidden", "true")
    expect(screen.getByRole("link", { name: "Zaregistrovat se" })).toHaveAttribute(
      "href",
      `/signup?from=${encodeURIComponent(`/pozvanka/${CODE}`)}`,
    )
    // the visitor's „Přidat do přátel“ (to the sign-in) gives way to the wall
    expect(screen.queryByRole("link", { name: "Přidat do přátel" })).not.toBeInTheDocument()
  })

  it("a signed-in user with the same address: the ordinary profile, no wall", async () => {
    await open(`/uzivatele/u9?pozvanka=${CODE}`, true)

    expect(await screen.findByRole("button", { name: "Přidat do přátel" })).toBeInTheDocument()
    expect(
      screen.queryByText("Chceš vidět, na jaké akce Tomáš Novák chodí?"),
    ).not.toBeInTheDocument()
    expect(urls().some((url) => url.includes("/invites/"))).toBe(false)
  })

  it("someone else's code on this profile: the ordinary visitor's profile", async () => {
    await open(`/uzivatele/u9?pozvanka=${OTHER}`, false)

    // Kam jde is in the tab Akce (N46)
    await userEvent.click(await screen.findByRole("tab", { name: "Akce" }))
    expect(await screen.findByText("Kam chodí, vidí jen přátelé.")).toBeInTheDocument()
    expect(screen.queryByTestId("invite-wall-placeholders")).not.toBeInTheDocument()
  })

  it("a malformed code in the address is dropped, never looked up", async () => {
    const app = await open("/uzivatele/u9?pozvanka=nope", false)

    await userEvent.click(await screen.findByRole("tab", { name: "Akce" }))
    expect(await screen.findByText("Kam chodí, vidí jen přátelé.")).toBeInTheDocument()
    expect(app.state.location.search).toEqual({})
    expect(urls().some((url) => url.includes("/invites/"))).toBe(false)
  })
})
