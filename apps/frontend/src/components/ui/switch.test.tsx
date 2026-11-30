import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { Switch } from "./switch"

describe("Switch (the kit's, DESIGN.md)", () => {
  it("is a switch a label names, and it toggles by click and by keyboard", async () => {
    const user = userEvent.setup()
    const onCheckedChange = vi.fn()
    render(
      <>
        <label htmlFor="s">Ukazovat mě</label>
        <Switch
          id="s"
          checked
          onCheckedChange={onCheckedChange}
        />
      </>,
    )

    const control = screen.getByRole("switch", { name: "Ukazovat mě" })
    expect(control).toBeChecked()
    await user.click(control)
    expect(onCheckedChange).toHaveBeenLastCalledWith(false)
    control.focus()
    await user.keyboard(" ")
    expect(onCheckedChange).toHaveBeenCalledTimes(2)
  })

  it("has no shadow, no dark shades and a full-colour focus ring; its target is 40 px high", () => {
    render(<Switch aria-label="Ukazovat mě" />)

    const classes = screen.getByRole("switch").className
    expect(classes).not.toMatch(/shadow/)
    // spelled apart: tokens.test.ts scans this file for the variant too
    expect(classes).not.toContain(["dark", ":"].join(""))
    expect(classes).not.toMatch(/ring-ring\//)
    expect(classes).toContain("focus-visible:ring-ring")
    // a 24 px track plus 8 px above and below (::after) — 40 px (DESIGN.md › Accessibility)
    expect(classes).toContain("h-6")
    expect(classes).toContain("after:-inset-y-2")
    // on: the primary button's dark green, never lime on white
    expect(classes).toContain("data-[state=checked]:bg-button-primary")
  })
})
