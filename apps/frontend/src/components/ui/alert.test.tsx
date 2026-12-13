import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { Alert, AlertTitle } from "./alert"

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

  it("a long title wraps instead of being cut to one line", () => {
    render(
      <Alert>
        <AlertTitle>Deaktivovanou akci nejde upravit. Nejdřív ji obnov.</AlertTitle>
      </Alert>,
    )

    expect(screen.getByText(/Nejdřív ji obnov/)).not.toHaveClass("line-clamp-1")
  })
})
