import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { SaveEventToggle } from "./SaveEventToggle"

describe("SaveEventToggle (PO-07, #546)", () => {
  it("is a toggle named „Uložit akci“, not pressed until saved", async () => {
    const onSavedChange = vi.fn()
    render(
      <SaveEventToggle
        isSaved={false}
        isPending={false}
        onSavedChange={onSavedChange}
        placement="panel"
      />,
    )

    const toggle = screen.getByRole("button", { name: "Uložit akci" })
    expect(toggle).toHaveAttribute("aria-pressed", "false")
    expect(toggle).toHaveAttribute("title", "Uložit akci")
    await userEvent.click(toggle)
    expect(onSavedChange).toHaveBeenCalledWith(true)
  })

  it("saved: pressed, „Uloženo“ on hover, and a click takes it back — the name stays", async () => {
    const onSavedChange = vi.fn()
    render(
      <SaveEventToggle
        isSaved
        isPending={false}
        onSavedChange={onSavedChange}
        placement="bar"
      />,
    )

    const toggle = screen.getByRole("button", { name: "Uložit akci" })
    expect(toggle).toHaveAttribute("aria-pressed", "true")
    expect(toggle).toHaveAttribute("title", "Uloženo")
    await userEvent.click(toggle)
    expect(onSavedChange).toHaveBeenCalledWith(false)
  })

  it("waits while the last click is on its way", () => {
    render(
      <SaveEventToggle
        isSaved={false}
        isPending
        onSavedChange={vi.fn()}
        placement="panel"
      />,
    )

    expect(screen.getByRole("button", { name: "Uložit akci" })).toBeDisabled()
  })

  it("is a 40 px target", () => {
    render(
      <SaveEventToggle
        isSaved={false}
        isPending={false}
        onSavedChange={vi.fn()}
        placement="bar"
      />,
    )

    expect(screen.getByRole("button", { name: "Uložit akci" })).toHaveClass("size-10")
  })

  it("on a card lies above the card's stretched link, though the card puts it order-first", () => {
    // a flex item paints in its order: without a z-index the title's link, later in the order,
    // covered it and a click opened the detail instead of saving (Moje › Uložené)
    render(
      <SaveEventToggle
        isSaved
        isPending={false}
        onSavedChange={vi.fn()}
        placement="card"
        label="Uložit akci Florbal"
      />,
    )

    expect(screen.getByRole("button", { name: "Uložit akci Florbal" })).toHaveClass(
      "relative",
      "z-1",
    )
  })
})
