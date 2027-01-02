import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createBrowserHistory } from "@tanstack/react-router"
import { act, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { authKeys } from "@/lib/auth-keys"
import { renderWithRouter } from "@/test/renderWithRouter"

import type { SessionUser } from "@/features/auth/api/authSessionQueryOptions"
import { authClient } from "@/features/auth/lib/auth-client"
import { safeRedirect } from "@/features/auth/lib/redirect"
import type { VerificationResult } from "@/features/auth/lib/verification-result"

import { EmailVerifiedDialog } from "./EmailVerifiedDialog"

vi.mock("@/features/auth/lib/auth-client", () => ({
  authClient: {
    sendVerificationEmail: vi.fn(() => Promise.resolve({ data: { status: true }, error: null })),
  },
}))

const verified: SessionUser = {
  id: "u1",
  email: "jana.novakova@example.com",
  name: "Jana Nováková",
  nickname: "Jana N.",
  username: "",
  emailVerified: true,
}
const unverified: SessionUser = { ...verified, emailVerified: false }

type RenderOptions = {
  url?: string
  /** `null`: a page opened as usual. */
  result?: VerificationResult | null
  /** `null`: signed out. */
  user?: SessionUser | null
}

/**
 * The dialog in the root on `url`, opened the way /email-overen opens it:
 * with `result` in the history state.
 */
const renderDialog = ({ url = "/akce", result = {}, user = verified }: RenderOptions = {}) => {
  const queryClient = new QueryClient()
  queryClient.setQueryData(authKeys.session(), user ? { user } : null)
  return renderWithRouter(
    <QueryClientProvider client={queryClient}>
      <EmailVerifiedDialog />
    </QueryClientProvider>,
    { url, state: result ? { emailVerification: result } : undefined },
  )
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe("EmailVerifiedDialog", () => {
  it("over the page the sign-up started from: the e-mail is verified, the page's address stays clean", async () => {
    const { router } = await renderDialog({ url: "/akce?obsazenost=chybi" })

    const dialog = screen.getByRole("dialog", { name: "E-mail je ověřený" })
    expect(dialog).toHaveTextContent(
      "Teď se můžeš hlásit na akce a zakládat vlastní akce i skupiny.",
    )

    await userEvent.click(within(dialog).getByRole("button", { name: "Procházet akce" }))

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(router.state.location.href).toBe("/akce?obsazenost=chybi")
  })

  it("closed, it's gone from the history entry: a reload or „Zpět“ to the page doesn't show it again", async () => {
    const { router } = await renderDialog({ url: "/akce/e1" })

    await userEvent.keyboard("{Escape}")

    await waitFor(() => expect(router.state.location.state.emailVerification).toBeUndefined())
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(router.history.location.state.emailVerification).toBeUndefined()
    expect(router.state.location.pathname).toBe("/akce/e1")
  })

  it("a page opened as usual has no dialog", async () => {
    await renderDialog({ result: null })

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it.each([
    ["/akce/abc", "Zpět na akci"],
    ["/akce", "Procházet akce"],
    ["/akce/nova", "Pokračovat"],
    ["/akce/abc/sprava", "Pokračovat"],
    ["/skupiny/g1", "Pokračovat"],
  ])("on %s the button says „%s“", async (url, label) => {
    await renderDialog({ url })

    expect(screen.getByRole("button", { name: label })).toBeInTheDocument()
  })

  it("signed out, a link that worked is a success too", async () => {
    await renderDialog({ user: null })

    expect(screen.getByRole("dialog", { name: "E-mail je ověřený" })).toBeInTheDocument()
  })

  it("is a panel when it asks for an e-mail, otherwise a short question", async () => {
    const { unmount } = await renderDialog({ result: { error: "TOKEN_EXPIRED" }, user: null })
    expect(await screen.findByRole("dialog")).toHaveAttribute("data-shape", "panel")
    unmount()

    await renderDialog({ result: { error: "TOKEN_EXPIRED" } })
    expect(await screen.findByRole("dialog")).toHaveAttribute("data-shape", "question")
  })

  it("an expired email-change link on Nastavení points to the form under it (QA-A136)", async () => {
    await renderDialog({
      url: "/profil/nastaveni",
      result: { error: "TOKEN_EXPIRED" },
      user: verified,
    })
    const dialog = screen.getByRole("dialog", { name: "E-mail se nepodařilo ověřit" })
    expect(dialog).toHaveTextContent("Nový odkaz ke změně e-mailu si vyžádej tady v Nastavení.")
    expect(dialog).not.toHaveTextContent("nic dalšího dělat nemusíš")
  })

  it("the link on the old address only confirms a change of the e-mail: the new one is next (review #702)", async () => {
    await renderDialog({ url: "/profil", result: { emailChangeConfirmed: true } })

    const dialog = screen.getByRole("dialog", { name: "Změna e-mailu je potvrzená" })
    expect(dialog).toHaveTextContent(
      "Teď ještě otevři odkaz, který jsme poslali na novou adresu. Do té doby platí původní.",
    )
    expect(dialog).not.toHaveTextContent("E-mail je ověřený")
    expect(within(dialog).getByRole("button", { name: "Pokračovat" })).toBeInTheDocument()
  })

  it("an expired link on the old address says it didn't work", async () => {
    await renderDialog({
      url: "/profil",
      result: { error: "TOKEN_EXPIRED", emailChangeConfirmed: true },
    })

    expect(screen.getByRole("dialog", { name: "E-mail se nepodařilo ověřit" })).toBeInTheDocument()
  })

  it("an older email-change link on the profile leads on to Nastavení (QA-A136)", async () => {
    await renderDialog({ url: "/profil", result: { error: "TOKEN_EXPIRED" }, user: verified })
    const dialog = screen.getByRole("dialog", { name: "E-mail se nepodařilo ověřit" })
    expect(dialog).toHaveTextContent("Nový odkaz ke změně e-mailu si vyžádej v Nastavení.")
    expect(within(dialog).getByRole("link", { name: "Otevřít Nastavení" })).toHaveAttribute(
      "href",
      "/profil/nastaveni",
    )
  })

  it("a failed link stays a failure even if another verified account is signed in", async () => {
    await renderDialog({ result: { error: "TOKEN_EXPIRED" }, user: verified })

    const dialog = screen.getByRole("dialog", { name: "E-mail se nepodařilo ověřit" })
    expect(dialog).toHaveTextContent(
      "Odkaz už vypršel. Pokud odkaz patří aktuálnímu účtu, e-mail už máš ověřený a nic dalšího dělat nemusíš.",
    )
    expect(within(dialog).queryByRole("button", { name: "Poslat odkaz znovu" })).toBeNull()
    expect(dialog).not.toHaveTextContent("Nový odkaz ke změně e-mailu")
  })

  it("an expired link, signed in: says so and sends a new one that leads back to this page", async () => {
    await renderDialog({ url: "/akce/e1", result: { error: "TOKEN_EXPIRED" }, user: unverified })

    const dialog = screen.getByRole("dialog", { name: "E-mail se nepodařilo ověřit" })
    expect(dialog).toHaveTextContent(
      "Odkaz už vypršel. Pro aktuální účet si můžeš poslat nový odkaz, platí 24 hodin.",
    )
    expect(within(dialog).getByRole("button", { name: "Zpět na akci" })).toBeInTheDocument()

    await userEvent.click(within(dialog).getByRole("button", { name: "Poslat odkaz znovu" }))

    await waitFor(() => expect(authClient.sendVerificationEmail).toHaveBeenCalledOnce())
    const [{ email, callbackURL }] = vi.mocked(authClient.sendVerificationEmail).mock.lastCall!
    expect(email).toBe("jana.novakova@example.com")
    const from = new URL(callbackURL!).searchParams.get("from") ?? undefined
    expect(safeRedirect(from, "/akce")).toBe("/akce/e1")
    // the link is on its way (a toast says so): nothing left in the dialog
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })

  it("a link that didn't work, signed out: says so and leads to sign in, back to this page", async () => {
    await renderDialog({ url: "/akce/e1", result: { error: "INVALID_TOKEN" }, user: null })

    const dialog = screen.getByRole("dialog", { name: "E-mail se nepodařilo ověřit" })
    expect(dialog).toHaveTextContent("Odkaz je neplatný. Zadej e-mail a pošli si nový odkaz.")
    const signIn = within(dialog).getByRole("link", { name: "Přihlásit se" })
    const loginUrl = new URL(signIn.getAttribute("href")!, window.location.origin)
    expect(loginUrl.pathname).toBe("/login")
    expect(safeRedirect(loginUrl.searchParams.get("from") ?? undefined, "/akce")).toBe("/akce/e1")
    expect(within(dialog).getByRole("button", { name: "Poslat odkaz znovu" })).toBeInTheDocument()
  })

  it("a link that didn't work, over the sign-in of a page that needs it: „Přihlásit se“ leaves that sign-in as it is", async () => {
    const { router } = await renderDialog({
      url: "/login?from=%2Fmoje-akce",
      result: { error: "TOKEN_EXPIRED" },
      user: null,
    })

    const dialog = screen.getByRole("dialog", { name: "E-mail se nepodařilo ověřit" })
    // not a link to /login again: its `from` would be the sign-in, and that leads nowhere
    expect(within(dialog).queryByRole("link", { name: "Přihlásit se" })).toBeNull()
    await userEvent.click(within(dialog).getByRole("button", { name: "Přihlásit se" }))

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(router.state.location.href).toBe("/login?from=%2Fmoje-akce")
  })

  it("resends directly from a failed link with a neutral confirmation and the original return page", async () => {
    await renderDialog({
      url: "/akce/e1?obsazenost=chybi",
      result: { error: "TOKEN_EXPIRED" },
      user: null,
    })
    const dialog = screen.getByRole("dialog")
    await userEvent.click(within(dialog).getByRole("button", { name: "Poslat odkaz znovu" }))
    expect(await screen.findByText("Vyplň e-mail")).toBeInTheDocument()
    expect(authClient.sendVerificationEmail).not.toHaveBeenCalled()
    await userEvent.type(screen.getByLabelText("E-mail k ověření"), "jana@example.com")
    await userEvent.click(within(dialog).getByRole("button", { name: "Poslat odkaz znovu" }))
    await waitFor(() => expect(authClient.sendVerificationEmail).toHaveBeenCalledOnce())
    const [request] = vi.mocked(authClient.sendVerificationEmail).mock.lastCall!
    expect(request.email).toBe("jana@example.com")
    expect(new URL(request.callbackURL!).searchParams.get("from")).toBe("/akce/e1?obsazenost=chybi")
    expect(await screen.findByRole("status")).toHaveTextContent("Pokud e-mail čeká na ověření")
  })

  it("stays open while the new link is being sent: its failure shows only there", async () => {
    let fail: (error: Error) => void = vi.fn()
    vi.mocked(authClient.sendVerificationEmail).mockReturnValueOnce(
      new Promise((_, reject) => {
        fail = reject
      }),
    )
    await renderDialog({ result: { error: "TOKEN_EXPIRED" }, user: null })
    await userEvent.type(screen.getByLabelText("E-mail k ověření"), "jana@example.com")
    await userEvent.click(screen.getByRole("button", { name: "Poslat odkaz znovu" }))

    await waitFor(() => expect(screen.getByRole("button", { name: "Zavřít" })).toBeDisabled())
    await userEvent.keyboard("{Escape}")
    expect(screen.getByRole("dialog")).toBeInTheDocument()

    fail(new Error("Zkontroluj připojení a zkus to znovu."))
    expect(await screen.findByRole("alert")).toHaveTextContent("Zkontroluj připojení")
    expect(screen.getByRole("button", { name: "Zavřít" })).toBeEnabled()
  })

  it("shows resend failure and allows another attempt", async () => {
    vi.mocked(authClient.sendVerificationEmail).mockRejectedValueOnce(
      new Error("Zkontroluj připojení a zkus to znovu."),
    )
    await renderDialog({ result: { error: "TOKEN_EXPIRED" }, user: null })
    await userEvent.type(screen.getByLabelText("E-mail k ověření"), "jana@example.com")
    await userEvent.click(screen.getByRole("button", { name: "Poslat odkaz znovu" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Zkontroluj připojení")
    expect(screen.getByRole("button", { name: "Poslat odkaz znovu" })).toBeEnabled()
  })

  it("an unknown code still says the link didn't work", async () => {
    await renderDialog({ result: { error: "SOMETHING_NEW" }, user: null })

    expect(screen.getByRole("dialog", { name: "E-mail se nepodařilo ověřit" })).toHaveTextContent(
      "Odkaz je neplatný.",
    )
  })

  it("reports the link result even when another unverified account is signed in", async () => {
    await renderDialog({ user: unverified })

    const dialog = screen.getByRole("dialog", { name: "E-mail je ověřený" })
    expect(dialog).toHaveTextContent("Pro pokračování se přihlas k ověřenému účtu.")
    expect(within(dialog).queryByRole("button", { name: "Poslat odkaz znovu" })).toBeNull()
  })
})

describe("verification sign-in history (#197)", () => {
  it("offers sign-in after successful verification while signed out, preserving the origin", async () => {
    const { router } = await renderDialog({ url: "/akce/e1?obsazenost=chybi", user: null })
    const dialog = screen.getByRole("dialog", { name: "E-mail je ověřený" })
    await userEvent.click(within(dialog).getByRole("link", { name: "Přihlásit se" }))
    await waitFor(() => expect(router.state.location.pathname).toBe("/login"))
    expect(
      new URL(router.state.location.href, window.location.origin).searchParams.get("from"),
    ).toBe("/akce/e1?obsazenost=chybi")
  })

  it.each([{}, { error: "INVALID_TOKEN" }])(
    "clears the origin history entry before sign-in so Back cannot reopen the dialog (%j)",
    async (result) => {
      const { router } = await renderDialog({ url: "/akce/e1", user: null, result })
      await userEvent.click(
        within(screen.getByRole("dialog")).getByRole("link", { name: "Přihlásit se" }),
      )
      await waitFor(() => expect(router.state.location.pathname).toBe("/login"))
      // The application's successful sign-in replaces /login with its from target.
      await act(() => router.navigate({ href: "/akce/e1", replace: true }))
      act(() => router.history.back())
      await waitFor(() => expect(router.state.location.pathname).toBe("/akce/e1"))
      expect(router.history.location.state.emailVerification).toBeUndefined()
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    },
  )

  it("sign-in opened in a new tab leaves this page and its dialog as they are", async () => {
    const { router } = await renderDialog({ url: "/akce/e1", user: null })
    // the browser would open the new tab; jsdom can't, so it stops here after
    // the router has had its say
    const stayHere = (event: Event) => event.preventDefault()
    window.addEventListener("click", stayHere)
    const user = userEvent.setup()
    await user.keyboard("{Control>}")
    await user.click(within(screen.getByRole("dialog")).getByRole("link", { name: "Přihlásit se" }))
    await user.keyboard("{/Control}")
    expect(router.state.location.pathname).toBe("/akce/e1")
    expect(router.history.location.state.emailVerification).toEqual({})
    expect(screen.getByRole("dialog")).toBeInTheDocument()
    window.removeEventListener("click", stayHere)
  })

  it("in a real browser history, the cleared entry is written before /login is pushed", async () => {
    // Browser history batches writes per tick; memory history does not, so
    // only this test sees a replace swallowed by the following push.
    window.history.replaceState(null, "", "/akce/e1")
    const replaceState = vi.spyOn(window.history, "replaceState")
    const pushState = vi.spyOn(window.history, "pushState")
    const history = createBrowserHistory()
    try {
      const queryClient = new QueryClient()
      queryClient.setQueryData(authKeys.session(), null)
      const { router } = await renderWithRouter(
        <QueryClientProvider client={queryClient}>
          <EmailVerifiedDialog />
        </QueryClientProvider>,
        { url: "/akce/e1", state: { emailVerification: {} }, history },
      )
      await userEvent.click(
        within(screen.getByRole("dialog")).getByRole("link", { name: "Přihlásit se" }),
      )
      await waitFor(() => expect(router.state.location.pathname).toBe("/login"))

      const pushIndex = pushState.mock.calls.findIndex(([, , url]) =>
        String(url).startsWith("/login"),
      )
      expect(pushIndex).toBeGreaterThanOrEqual(0)
      const pushOrder = pushState.mock.invocationCallOrder[pushIndex]!
      const cleared = replaceState.mock.calls.findIndex(
        ([state, , url], i) =>
          url === "/akce/e1" &&
          (state as Record<string, unknown> | null)?.emailVerification === undefined &&
          replaceState.mock.invocationCallOrder[i]! < pushOrder,
      )
      expect(cleared).toBeGreaterThanOrEqual(0)
    } finally {
      history.destroy()
      replaceState.mockRestore()
      pushState.mockRestore()
      window.history.replaceState(null, "", "/")
    }
  })

  it("successful verification over /login closes onto the existing sign-in destination", async () => {
    const { router } = await renderDialog({ url: "/login?from=%2Fmoje-akce", user: null })
    // one way out: a second button closing onto the same form would say the same
    expect(screen.queryByRole("button", { name: "Pokračovat" })).toBeNull()
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Přihlásit se" }),
    )
    await waitFor(() => expect(router.state.location.state.emailVerification).toBeUndefined())
    expect(router.state.location.href).toBe("/login?from=%2Fmoje-akce")
  })
})
