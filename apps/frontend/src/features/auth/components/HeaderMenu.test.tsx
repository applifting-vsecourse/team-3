import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { authKeys } from "@/lib/auth-keys"
import { renderWithRouter } from "@/test/renderWithRouter"

import { HeaderMenu } from "@/features/auth/components/HeaderMenu"

// which page signing in returns to is the hook's (tested with the app's routes in router.test.tsx)
vi.mock("@/features/auth/hooks/useAuthLinkFrom", () => ({
  useAuthLinkFrom: () => "/akce?lokalita=praha-8",
}))

vi.mock("@/features/auth/lib/auth-client", () => ({
  authClient: { getSession: vi.fn().mockResolvedValue({ data: null, error: null }) },
}))

const user = { id: "u1", email: "petra@example.com", name: "Petra Nováková", emailVerified: true }

describe("HeaderMenu", () => {
  it("leads to Můj profil from the user menu, the only way there on desktop (#178)", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    queryClient.setQueryData(authKeys.session(), { user })
    const { router } = await renderWithRouter(
      <QueryClientProvider client={queryClient}>
        <HeaderMenu />
      </QueryClientProvider>,
    )

    await userEvent.click(
      screen.getByRole("button", { name: "PN – Petra Nováková, uživatelské menu" }),
    )
    await userEvent.click(await screen.findByRole("menuitem", { name: "Můj profil" }))

    expect(router.state.location.pathname).toBe("/profil")
  })

  // WCAG 2.5.3 Label in Name (#298): the button's name starts with the initials it shows
  it("names the avatar button with the initials it shows and whose menu it is", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    queryClient.setQueryData(authKeys.session(), { user })
    await renderWithRouter(
      <QueryClientProvider client={queryClient}>
        <HeaderMenu />
      </QueryClientProvider>,
    )

    const button = screen.getByRole("button", { name: /Petra Nováková/ })
    expect(button.getAttribute("aria-label")?.startsWith(button.textContent.trim())).toBe(true)
  })

  // #370: signing in from the header comes back to the page, as „Přihlásit se na akci“ does
  it("signing in or up from the header comes back to this page", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    queryClient.setQueryData(authKeys.session(), null)
    await renderWithRouter(
      <QueryClientProvider client={queryClient}>
        <HeaderMenu />
      </QueryClientProvider>,
    )

    const from = `from=${encodeURIComponent("/akce?lokalita=praha-8")}`
    expect(screen.getByRole("link", { name: "Přihlásit se" })).toHaveAttribute(
      "href",
      `/login?${from}`,
    )
    expect(screen.getByRole("link", { name: "Registrovat" })).toHaveAttribute(
      "href",
      `/signup?${from}`,
    )
  })

  // #469: a phone signs in once, from the bottom navigation („Přihlásit“), the landing page too
  it("keeps „Přihlásit se“ and „Registrovat“ to desktop: a phone has „Přihlásit“ below", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    queryClient.setQueryData(authKeys.session(), null)
    await renderWithRouter(
      <QueryClientProvider client={queryClient}>
        <HeaderMenu />
      </QueryClientProvider>,
    )

    const links = screen.getByRole("link", { name: "Přihlásit se" }).parentElement
    expect(links).toHaveClass("hidden", "md:flex")
    expect(links).not.toHaveClass("flex")
  })

  // PO 26. 11.: „Superadmin nemá nikde žádnou sekci v menu.“
  it.each([
    ["the superadmin has „Správa HobbyHubu“", "admin", true],
    ["anyone else hasn't", "user", false],
  ])("%s", async (_case, role, isShown) => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    queryClient.setQueryData(authKeys.session(), { user: { ...user, role } })
    await renderWithRouter(
      <QueryClientProvider client={queryClient}>
        <HeaderMenu />
      </QueryClientProvider>,
    )

    await userEvent.click(
      screen.getByRole("button", { name: "PN – Petra Nováková, uživatelské menu" }),
    )
    await screen.findByRole("menuitem", { name: "Můj profil" })
    const admin = screen.queryByRole("menuitem", { name: "Správa HobbyHubu" })
    if (isShown) expect(admin).toHaveAttribute("href", "/sprava")
    else expect(admin).not.toBeInTheDocument()
  })
})
