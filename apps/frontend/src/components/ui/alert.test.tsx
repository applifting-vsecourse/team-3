import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { Alert, AlertDescription, AlertTitle } from "./alert"

describe("Alert (QA-A174)", () => {
  it("only an error interrupts a screen reader", () => {
    render(
      <>
        <Alert variant="destructive">
          <AlertTitle>Akci se nepodařilo načíst</AlertTitle>
        </Alert>
        <Alert variant="info">
          <AlertTitle>Toto je simulovaná platba, nic se neplatí.</AlertTitle>
        </Alert>
      </>,
    )

    expect(screen.getAllByRole("alert")).toHaveLength(1)
    expect(screen.getByRole("alert")).toHaveTextContent("Akci se nepodařilo načíst")
  })

  it("the tone is only in the icon's tile: every alert is the same white card", () => {
    const { container } = render(
      <>
        <Alert variant="info">
          <svg />
          <AlertTitle>Žádost čeká</AlertTitle>
        </Alert>
        <Alert variant="neutral">
          <svg />
          <AlertTitle>Akce už proběhla</AlertTitle>
        </Alert>
      </>,
    )

    const [info, neutral] = container.querySelectorAll('[data-slot="alert"]')
    for (const alert of [info, neutral]) {
      expect(alert).toHaveClass("bg-card", "border-card-border", "rounded-2xl")
    }
    expect(info).toHaveClass("[&>svg]:bg-secondary")
    expect(neutral).toHaveClass("[&>svg]:bg-muted")
  })

  it("a text on its own is the message, not a quiet second line", () => {
    render(
      <Alert variant="destructive">
        <AlertDescription>E-mail nebo heslo nesedí.</AlertDescription>
      </Alert>,
    )

    expect(screen.getByRole("alert")).toHaveClass("border-destructive")
    expect(screen.getByText("E-mail nebo heslo nesedí.")).toHaveClass("only:text-foreground")
  })

  it("a long title wraps instead of being cut to one line", () => {
    render(
      <Alert>
        <AlertTitle>Deaktivovanou akci nejde upravit. Nejdřív ji obnov.</AlertTitle>
      </Alert>,
    )

    expect(screen.getByText(/Nejdřív ji obnov/)).not.toHaveClass("line-clamp-1")
  })
})
