import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { BottomNav } from "@/components/BottomNav/BottomNav"
import { renderWithRouter } from "@/test/renderWithRouter"

describe("BottomNav", () => {
  // #370: „Přihlásit“ comes back to the page it was tapped on
  it("„Přihlásit“ carries the page to come back to", async () => {
    await renderWithRouter(
      <BottomNav
        isSignedIn={false}
        isSessionPending={false}
        signInFrom="/akce/abc"
      />,
    )

    expect(screen.getByRole("link", { name: "Přihlásit" })).toHaveAttribute(
      "href",
      `/login?from=${encodeURIComponent("/akce/abc")}`,
    )
  })

  it("without a page to come back to, plain /login", async () => {
    await renderWithRouter(
      <BottomNav
        isSignedIn={false}
        isSessionPending={false}
      />,
    )

    expect(screen.getByRole("link", { name: "Přihlásit" })).toHaveAttribute("href", "/login")
  })

  // N38, #596: Najdi parťáka isn't hidden — the middle of five
  it("a signed-in user gets Parťáci in the middle", async () => {
    await renderWithRouter(
      <BottomNav
        isSignedIn
        isSessionPending={false}
      />,
    )

    const names = screen.getAllByRole("link").map((link) => link.textContent)
    expect(names).toEqual(["Akce", "Skupiny", "Parťáci", "Moje", "Profil"])
    expect(screen.getByRole("link", { name: "Parťáci" })).toHaveAttribute("href", "/partaci")
  })

  it("a visitor has no Parťáci", async () => {
    await renderWithRouter(
      <BottomNav
        isSignedIn={false}
        isSessionPending={false}
      />,
    )

    expect(screen.queryByRole("link", { name: "Parťáci" })).toBeNull()
  })
})
