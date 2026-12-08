import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router"
import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { router } from "@/app/router"
import { authKeys } from "@/lib/auth-keys"

import type { Session } from "@/features/auth/api/authSessionQueryOptions"
import { authClient } from "@/features/auth/lib/auth-client"

vi.mock("@/features/auth/lib/auth-client", () => ({
  authClient: { getSession: vi.fn(), resetPassword: vi.fn(), requestPasswordReset: vi.fn() },
}))

const user = {
  id: "u1",
  email: "user@example.com",
  name: "Jana Nováková",
  nickname: "Jana Nováková",
  emailVerified: true,
  ageConfirmedAt: "2026-01-01T00:00:00.000Z",
}
type TestUser = Omit<typeof user, "ageConfirmedAt"> & {
  ageConfirmedAt: string | null
  onboardingCompletedAt?: string | null
}

/**
 * The app's own routes and pages on `url`, for a visitor or a signed-in user.
 * `cachedUser` is what the app already has of that user, e.g. still unverified
 * right after the sign-up; the server then says `user`.
 */
async function renderApp(
  url: string,
  {
    isSignedIn = false,
    cachedUser = user,
    serverUser = user,
    isSessionUnavailable = false,
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  }: {
    isSignedIn?: boolean
    cachedUser?: TestUser | null
    serverUser?: TestUser
    isSessionUnavailable?: boolean
    queryClient?: QueryClient
  } = {},
) {
  queryClient.setQueryData(
    authKeys.session(),
    isSignedIn && cachedUser ? { user: cachedUser } : null,
  )
  // what the server says when the session is fetched anew
  vi.mocked(authClient.getSession).mockResolvedValue({
    data: isSignedIn ? { user: serverUser, session: {} } : null,
    error: null,
  })
  if (isSessionUnavailable) vi.mocked(authClient.getSession).mockRejectedValue(new Error("Offline"))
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

// the API answers every page's request with an empty list
const stubApi = () =>
  vi.stubGlobal(
    "fetch",
    vi.fn(() =>
      Promise.resolve(
        new Response("[]", { status: 200, headers: { "content-type": "application/json" } }),
      ),
    ),
  )

describe("router", () => {
  // the toaster in the root follows the system scheme; jsdom has no matchMedia
  beforeEach(() => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
  })
  afterEach(() => vi.unstubAllGlobals())

  // DESIGN.md › Layout: „Every page keeps the app chrome“ – a broken shared
  // link still lands in HobbyHub
  it("an unknown address is a page of the app: the header, the 404 and the bottom navigation", async () => {
    await renderApp("/neco-co-neni")

    expect(
      await screen.findByRole("heading", { level: 1, name: "Stránka nenalezena" }),
    ).toBeInTheDocument()
    const header = screen.getByRole("banner")
    expect(within(header).getByRole("link", { name: "HobbyHub" })).toHaveAttribute("href", "/")
    expect(within(header).getByRole("link", { name: "Skupiny" })).toHaveAttribute(
      "href",
      "/skupiny",
    )
    // the header's navigation (desktop) and the bottom one (mobile)
    expect(screen.getAllByRole("navigation", { name: "Hlavní navigace" })).toHaveLength(2)
  })

  // inside the signed-in layout the 404 would get that layout's header on top of its own
  it("an unknown address under a signed-in page has the header once", async () => {
    stubApi()
    await renderApp("/moje/neco", { isSignedIn: true })

    expect(
      await screen.findByRole("heading", { level: 1, name: "Stránka nenalezena" }),
    ).toBeInTheDocument()
    expect(screen.getAllByRole("banner")).toHaveLength(1)
    expect(document.querySelectorAll("main")).toHaveLength(1)
  })

  it("starts onboarding only after a newly signed-in Google user confirms their age", async () => {
    stubApi()
    const pending = { ...user, ageConfirmedAt: null, onboardingCompletedAt: null }
    const app = await renderApp("/akce", {
      isSignedIn: true,
      cachedUser: pending,
      serverUser: pending,
    })

    const dialog = await screen.findByRole("dialog", { name: "Potvrď svůj věk" })
    expect(app.state.location.pathname).toBe("/akce")
    vi.mocked(authClient.getSession).mockResolvedValue({
      data: { user: { ...pending, ageConfirmedAt: user.ageConfirmedAt }, session: {} },
      error: null,
    })
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Potvrzuji, že mi je alespoň 18 let" }),
    )

    expect(await screen.findByRole("heading", { name: "Kde se potkáme?" })).toBeInTheDocument()
    expect(app.state.location.pathname).toBe("/vitej")
  })

  // #155: the result in a dialog over that page, not on an empty page of its own
  describe("the link in the verification e-mail (/email-overen, old links too)", () => {
    // where the sign-up started, as the link carries it: encoded once since #186,
    // twice in links sent before it (still valid for 24 h)
    const fromGroups = "/skupiny?q=volejbal"

    it("starts onboarding after verifying a new account and keeps the return page", async () => {
      stubApi()
      const app = await renderApp(`/email-overen?from=${encodeURIComponent(fromGroups)}`, {
        isSignedIn: true,
        cachedUser: null,
        serverUser: { ...user, onboardingCompletedAt: null },
      })

      expect(await screen.findByRole("heading", { name: "Kde se potkáme?" })).toBeInTheDocument()
      expect(app.state.location.pathname).toBe("/vitej")
      expect(app.state.location.search).toEqual({ from: fromGroups })
      expect(screen.queryByRole("dialog", { name: "E-mail je ověřený" })).not.toBeInTheDocument()
    })

    it.each([
      ["encoded once", encodeURIComponent(fromGroups)],
      ["encoded twice, the old format", encodeURIComponent(encodeURIComponent(fromGroups))],
    ])(
      "leads back to the page the sign-up started from, with „E-mail je ověřený“ over it (%s)",
      async (_, from) => {
        stubApi()
        // the app still has the session from before the link: unverified
        const app = await renderApp(`/email-overen?from=${from}`, {
          isSignedIn: true,
          cachedUser: { ...user, emailVerified: false },
        })

        // the session was fetched anew before the dialog trusted it: success,
        // never „not verified“ first
        expect(await screen.findByRole("dialog", { name: "E-mail je ověřený" })).toBeInTheDocument()
        expect(screen.queryByText(/Ověř si e-mail/)).not.toBeInTheDocument()
        expect(authClient.getSession).toHaveBeenCalled()
        // the page's own address, nothing added to it; „Zpět“ doesn't lead to /email-overen
        expect(app.state.location.href).toBe("/skupiny?q=volejbal")
        expect(app.history.length).toBe(1)
      },
    )

    it.each([null, { ...user, id: "other", email: "other@example.com" }])(
      "loads the new cookie session before entering a protected return page (cached=%j)",
      async (cachedUser) => {
        stubApi()
        const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
        const app = await renderApp("/email-overen?from=%2Fmoje%2Fakce", {
          isSignedIn: true,
          cachedUser,
          queryClient,
        })
        expect(app.state.location.pathname).toBe("/moje/akce")
        const fresh = queryClient.getQueryData<Session>(authKeys.session())
        expect(fresh?.user.id).toBe(user.id)
        expect(fresh?.user.emailVerified).toBe(true)
        const dialog = await screen.findByRole("dialog", { name: "E-mail je ověřený" })
        expect(within(dialog).queryByRole("link", { name: "Přihlásit se" })).not.toBeInTheDocument()
      },
    )

    it("the link that confirmed a change on the old address: the new address is next, nothing is verified yet (review #702)", async () => {
      stubApi()
      await renderApp("/email-overen?from=%2Fmoje%2Fakce&zmena=potvrzena", { isSignedIn: true })

      expect(
        await screen.findByRole("dialog", { name: "Změna e-mailu je potvrzená" }),
      ).toBeInTheDocument()
      expect(screen.queryByRole("dialog", { name: "E-mail je ověřený" })).not.toBeInTheDocument()
    })

    it("does not trust a cached account if refreshing the verification session fails", async () => {
      stubApi()
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
      const app = await renderApp("/email-overen?from=%2Fmoje%2Fakce", {
        isSignedIn: true,
        cachedUser: { ...user, id: "old-account" },
        isSessionUnavailable: true,
        queryClient,
      })
      expect(app.state.location.pathname).toBe("/login")
      expect(queryClient.getQueryData<Session>(authKeys.session())?.user).toBeUndefined()
    })

    it("a link that didn't work: the dialog explains it, over the events without `from`", async () => {
      stubApi()
      const app = await renderApp("/email-overen?error=TOKEN_EXPIRED")

      expect(
        await screen.findByRole("dialog", { name: "E-mail se nepodařilo ověřit" }),
      ).toBeInTheDocument()
      expect(app.state.location.pathname).toBe("/akce")
    })

    it("from a page that needs signing in, signed out: the sign-in leads there, with the dialog over it", async () => {
      stubApi()
      const app = await renderApp(`/email-overen?from=${encodeURIComponent("/moje-akce")}`)

      expect(await screen.findByRole("dialog", { name: "E-mail je ověřený" })).toBeInTheDocument()
      // the old address of Moje akce leads to its new one, the dialog along (#304)
      expect(app.state.location.href).toBe("/login?from=%2Fmoje%2Fakce")
    })

    it("the same with an old link, `from` encoded twice", async () => {
      stubApi()
      const from = encodeURIComponent(encodeURIComponent("/moje-akce"))
      const app = await renderApp(`/email-overen?from=${from}`)

      expect(await screen.findByRole("dialog", { name: "E-mail je ověřený" })).toBeInTheDocument()
      expect(app.state.location.pathname).toBe("/login")
    })
  })
  describe("opening a password reset link (#345)", () => {
    it("offers a new link immediately when the e-mail link expired or was used", async () => {
      stubApi()
      await renderApp("/reset-password?error=INVALID_TOKEN")

      expect(await screen.findByText(/Odkaz vypršel, už se použil/)).toBeInTheDocument()
      expect(screen.queryByLabelText("Nové heslo")).not.toBeInTheDocument()
      expect(screen.getByRole("link", { name: "Poslat nový odkaz" })).toHaveAttribute(
        "href",
        "/zapomenute-heslo",
      )
    })

    it("offers a new link when an older direct link is rejected on submit", async () => {
      stubApi()
      vi.mocked(authClient.resetPassword).mockResolvedValueOnce({
        data: null,
        error: {
          code: "INVALID_TOKEN",
          message: "Invalid token",
          status: 400,
          statusText: "Bad Request",
        },
      })
      await renderApp("/reset-password?token=old-link")

      await userEvent.type(await screen.findByLabelText("Nové heslo"), "nove-heslo-2026")
      await userEvent.type(screen.getByLabelText("Nové heslo znovu"), "nove-heslo-2026")
      await userEvent.click(screen.getByRole("button", { name: "Nastavit heslo" }))

      expect(await screen.findByText(/Odkaz vypršel, už se použil/)).toBeInTheDocument()
      expect(screen.queryByLabelText("Nové heslo")).not.toBeInTheDocument()
      expect(screen.getByRole("link", { name: "Poslat nový odkaz" })).toHaveAttribute(
        "href",
        "/zapomenute-heslo",
      )
    })

    it("takes the user to sign-in after saving the new password", async () => {
      stubApi()
      vi.mocked(authClient.resetPassword).mockResolvedValueOnce({
        data: { status: true },
        error: null,
      })
      const app = await renderApp("/reset-password?token=valid-link")

      await userEvent.type(await screen.findByLabelText("Nové heslo"), "nove-heslo-2026")
      await userEvent.type(screen.getByLabelText("Nové heslo znovu"), "nove-heslo-2026")
      await userEvent.click(screen.getByRole("button", { name: "Nastavit heslo" }))

      expect(await screen.findByRole("heading", { name: "Přihlášení" })).toBeInTheDocument()
      expect(app.state.location.pathname).toBe("/login")
      expect(app.history.length).toBe(1)
    })

    it("keeps the page signing in started from, through the e-mail and the reset (QA-A143)", async () => {
      stubApi()
      localStorage.clear()
      const login = await renderApp("/login?from=%2Fakce%2Fukazka")
      await userEvent.click(await screen.findByRole("link", { name: "Zapomenuté heslo?" }))
      expect(login.state.location.search).toEqual({ from: "/akce/ukazka" })
      vi.mocked(authClient.requestPasswordReset).mockResolvedValueOnce({
        data: { status: true },
        error: null,
      })
      await userEvent.type(await screen.findByLabelText("E-mail"), "jana@example.com")
      await userEvent.click(screen.getByRole("button", { name: /Poslat odkaz/ }))
      await screen.findByText(/Pokud k e-mailu/)

      // the link in the e-mail: a new tab without `from`
      cleanup()
      vi.mocked(authClient.resetPassword).mockResolvedValueOnce({
        data: { status: true },
        error: null,
      })
      const app = await renderApp("/reset-password?token=valid-link")
      await userEvent.type(await screen.findByLabelText("Nové heslo"), "nove-heslo-2026")
      await userEvent.type(screen.getByLabelText("Nové heslo znovu"), "nove-heslo-2026")
      await userEvent.click(screen.getByRole("button", { name: "Nastavit heslo" }))

      expect(await screen.findByRole("heading", { name: "Přihlášení" })).toBeInTheDocument()
      expect(app.state.location.search).toEqual({ from: "/akce/ukazka" })
    })
  })

  // #370: the sign-in pages have a way back, to the page signing in returns to
  describe("back link on sign-in and sign-up", () => {
    it.each([
      ["/login?from=%2Fakce%2Fukazka", "Detail akce", "/akce/ukazka"],
      ["/signup?from=%2Fskupiny", "Skupiny", "/skupiny"],
      ["/login", "Úvod", "/"],
      // a protected page would only lead back here (review #395)
      ["/login?from=%2Fmoje%2Fakce", "Úvod", "/"],
      ["/login?from=%2Fakce%2Fukazka%2Fhodnoceni", "Úvod", "/"],
      ["/login?from=%2Fakce%2Fnova", "Úvod", "/"],
      ["/login?from=%2Fuzivatele%2Fu1", "Zpět", "/uzivatele/u1"],
    ])("%s opened from a link: „%s“ leads to %s", async (url, label, href) => {
      stubApi()
      await renderApp(url)

      const main = await screen.findByRole("main")
      expect(within(main).getByRole("link", { name: label })).toHaveAttribute("href", href)
    })

    it("with history goes back to the page it came from, filters included", async () => {
      stubApi()
      const app = await renderApp("/akce?lokalita=praha-8")
      await app.navigate({ to: "/login", search: { from: "/akce?lokalita=praha-8" } })

      await screen.findByRole("heading", { name: "Přihlášení" })
      // this test's router doesn't remember the pages (app/router.ts does): the link leads to
      // `from` and says where (QA-02)
      await userEvent.click(within(screen.getByRole("main")).getByRole("link", { name: "Akce" }))

      expect(app.state.location.href).toBe("/akce?lokalita=praha-8")
    })

    // review #395: from the landing page there is nothing to come back to, so the welcome stays
    it.each([
      ["/login?from=%2F", "Vítej zpátky v HobbyHubu."],
      ["/login?from=%2Fakce", "Po přihlášení tě vrátíme zpátky."],
    ])("%s says „%s“", async (url, line) => {
      stubApi()
      await renderApp(url)

      expect(await screen.findByText(line)).toBeInTheDocument()
    })
  })

  // #370: the header's „Přihlásit se“ comes back to the page, filters included
  it("on a page of the app the header's „Přihlásit se“ carries the page as `from`", async () => {
    stubApi()
    await renderApp("/skupiny")

    await screen.findByRole("heading", { level: 1 })
    expect(screen.getByRole("banner").querySelector('a[href^="/login"]')).toHaveAttribute(
      "href",
      `/login?from=${encodeURIComponent("/skupiny")}`,
    )
  })

  // review #395: signing in from a page that doesn't exist would end on it again
  it("on the 404 the header's „Přihlásit se“ carries no `from`", async () => {
    stubApi()
    await renderApp("/tohle-neexistuje")

    await screen.findByRole("heading", { name: "Stránka nenalezena" })
    expect(screen.getByRole("banner").querySelector('a[href^="/login"]')).toHaveAttribute(
      "href",
      "/login",
    )
  })

  // #198: what Google (through BetterAuth) sends back to the page the sign-in started on
  describe("back from Google with an error", () => {
    it("on /signup: a cancelled Google sign-up preserves the original destination", async () => {
      stubApi()
      await renderApp("/signup?error=access_denied&from=%2Fakce%2Fukazka")

      expect(
        await screen.findByText(
          "Registrace přes Google je zrušená. Zkus to znovu, nebo se zaregistruj e-mailem.",
        ),
      ).toBeInTheDocument()
      expect(screen.getByRole("link", { name: "Přihlas se" })).toHaveAttribute(
        "href",
        "/login?from=%2Fakce%2Fukazka",
      )
    })

    it.each(["state_not_found", "invalid_callback_request"])(
      "on /login: a %s error gets a Czech explanation",
      async (error) => {
        stubApi()
        await renderApp(`/login?error=${error}`)

        expect(
          await screen.findByText("Přihlášení přes Google se nepovedlo. Zkus to prosím znovu."),
        ).toBeInTheDocument()
      },
    )
  })
})
