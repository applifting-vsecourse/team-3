import { act, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import { SESSION_EXPIRED_EVENT } from "@/lib/sessionExpired"
import { renderWithRouter } from "@/test/renderWithRouter"

import { SessionExpiredDialog } from "./SessionExpiredDialog"

describe("SessionExpiredDialog (QA-A145)", () => {
  it("a 401 offers signing in again and coming back to this page", async () => {
    await renderWithRouter(<SessionExpiredDialog />, { url: "/akce/e1/upravit" })
    expect(screen.queryByRole("dialog")).toBeNull()

    act(() => {
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
    })

    const dialog = await screen.findByRole("dialog", { name: "Přihlášení vypršelo" })
    expect(dialog).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Přihlásit se" })).toHaveAttribute(
      "href",
      "/login?from=%2Fakce%2Fe1%2Fupravit",
    )
    await userEvent.click(screen.getByRole("button", { name: "Zůstat tady" }))
    expect(screen.queryByRole("dialog")).toBeNull()
  })
})
