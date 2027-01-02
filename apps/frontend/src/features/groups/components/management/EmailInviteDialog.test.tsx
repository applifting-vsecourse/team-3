import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { EmailInviteDialog } from "./EmailInviteDialog"

describe("EmailInviteDialog", () => {
  it("„Zavřít“ asks before a typed address is lost, as the cross does", async () => {
    const onClose = vi.fn()
    await renderWithRouter(
      <EmailInviteDialog
        groupId="g1"
        isOpen
        onClose={onClose}
        onCloseAutoFocus={vi.fn()}
      />,
    )
    await userEvent.type(screen.getByLabelText("E-mail"), "petr@")

    // the button in the window, then the cross
    await userEvent.click(screen.getAllByRole("button", { name: "Zavřít" })[0]!)

    expect(screen.getByRole("dialog", { name: "Odejít bez uložení?" })).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })
})
