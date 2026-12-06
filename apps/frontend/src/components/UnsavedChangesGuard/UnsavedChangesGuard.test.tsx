import { act, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { UnsavedChangesGuard } from "./UnsavedChangesGuard"

const leave = (router: Awaited<ReturnType<typeof renderWithRouter>>["router"], to: string) =>
  act(() => {
    void router.navigate({ to })
  })

describe("UnsavedChangesGuard (QA-A103)", () => {
  it("with unsaved changes, leaving asks first; „Zůstat“ stays", async () => {
    const { router } = await renderWithRouter(<UnsavedChangesGuard isDirty />, {
      url: "/akce/nova",
    })

    leave(router, "/akce")

    expect(await screen.findByRole("dialog", { name: "Odejít bez uložení?" })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Zůstat" }))
    expect(router.state.location.pathname).toBe("/akce/nova")
  })

  it("„Odejít“ goes where the link led", async () => {
    const { router } = await renderWithRouter(<UnsavedChangesGuard isDirty />, {
      url: "/akce/nova",
    })

    leave(router, "/akce")
    await userEvent.click(await screen.findByRole("button", { name: "Odejít" }))

    await vi.waitFor(() => expect(router.state.location.pathname).toBe("/akce"))
  })

  it("nothing to lose, or the draft carried along: no question", async () => {
    const clean = await renderWithRouter(<UnsavedChangesGuard isDirty={false} />, {
      url: "/akce/nova",
    })
    leave(clean.router, "/akce")
    await vi.waitFor(() => expect(clean.router.state.location.pathname).toBe("/akce"))
    clean.unmount()

    const carried = await renderWithRouter(
      <UnsavedChangesGuard
        isDirty
        isCarriedTo={(pathname) => pathname === "/skupiny/g1/akce/nova"}
      />,
      { url: "/akce/nova" },
    )
    leave(carried.router, "/skupiny/g1/akce/nova")
    await vi.waitFor(() =>
      expect(carried.router.state.location.pathname).toBe("/skupiny/g1/akce/nova"),
    )
    expect(screen.queryByRole("dialog")).toBeNull()
  })
})
