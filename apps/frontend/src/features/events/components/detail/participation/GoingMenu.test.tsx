import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, it, vi } from "vitest"

import { GoingMenu } from "./GoingMenu"

it("„Zpět“ gives the focus back to the button: the menu's item that opened the window is gone", async () => {
  render(
    <GoingMenu
      label="Jdu · koná se"
      isPending={false}
      onLeave={vi.fn()}
    />,
  )
  const button = screen.getByRole("button", { name: "Jdu · koná se" })
  await userEvent.click(button)
  await userEvent.click(screen.getByRole("menuitem", { name: "Odhlásit se z akce" }))

  await userEvent.click(await screen.findByRole("button", { name: "Zpět" }))

  await waitFor(() => expect(button).toHaveFocus())
})
