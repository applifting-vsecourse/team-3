import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { Button } from "@/components/ui/button"
import { renderWithRouter } from "@/test/renderWithRouter"

import { SubBar } from "./SubBar"

describe("SubBar", () => {
  it("gives the action a 40 px touch target (DESIGN.md)", async () => {
    const { container } = await renderWithRouter(
      <SubBar
        back={{ to: "/akce", fallbackLabel: "Akce" }}
        label="Detail akce"
        action={<Button size="sm">Sdílet</Button>}
      />,
    )
    const button = await screen.findByRole("button", { name: "Sdílet" })
    const slot = container.querySelector("[data-slot=sub-bar-action]")
    expect(slot).toContainElement(button)
    expect(slot).toHaveClass("[&_button]:min-h-10", "[&_a]:min-h-10")
  })

  it("renders no empty action slot", async () => {
    const { container } = await renderWithRouter(
      <SubBar
        back={{ to: "/akce", fallbackLabel: "Akce" }}
        label="Detail akce"
      />,
    )
    expect(container.querySelector("[data-slot=sub-bar-action]")).toBeNull()
  })
})
