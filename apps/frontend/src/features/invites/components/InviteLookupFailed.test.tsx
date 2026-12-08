import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { InviteLookupFailed } from "./InviteLookupFailed"

describe("an invite link that couldn't be looked up (QA-A217)", () => {
  it("says so and offers to try again, or the events", async () => {
    const onRetry = vi.fn()
    await renderWithRouter(<InviteLookupFailed onRetry={onRetry} />)

    expect(
      screen.getByRole("heading", { level: 1, name: "Pozvánku se nepodařilo načíst" }),
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Zkusit znovu" }))
    expect(onRetry).toHaveBeenCalledOnce()
    expect(screen.getByRole("link", { name: "Procházet akce" })).toHaveAttribute("href", "/akce")
  })
})
