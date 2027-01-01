import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { EmptyState } from "./EmptyState"

describe("EmptyState", () => {
  it("says what is missing, what would be here and offers the way on", () => {
    render(
      <EmptyState
        title="Zatím nemáš nic uloženého"
        action={<a href="/akce">Projít akce</a>}
      >
        Akci, o které přemýšlíš, si ulož ikonou záložky.
      </EmptyState>,
    )

    expect(screen.getByText("Zatím nemáš nic uloženého")).toBeInTheDocument()
    expect(screen.getByText("Akci, o které přemýšlíš, si ulož ikonou záložky.")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Projít akce" })).toBeInTheDocument()
  })

  it("the mark is decoration: a screen reader hears only the words", () => {
    const { container } = render(<EmptyState title="Zatím tu nic není">Dáme ti vědět.</EmptyState>)

    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true")
    expect(screen.queryByRole("heading")).toBeNull()
  })
})
