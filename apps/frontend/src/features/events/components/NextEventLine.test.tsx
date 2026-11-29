import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { NextEventLine } from "@/features/events/components/NextEventLine"

// Sat 7. 11. 2026, 18:00 in Prague
const nextEvent = {
  id: "e9",
  title: "Deskovky v Karlíně",
  startsAt: new Date("2026-11-07T17:00:00.000Z"),
}

describe("NextEventLine (#548)", () => {
  it("„Příště“, the date and a link to the next event", async () => {
    await renderWithRouter(<NextEventLine nextEvent={nextEvent} />)

    expect(screen.getByText("Příště:").closest("p")).toHaveTextContent(
      "Příště: So 7. 11. · 18:00 · Deskovky v Karlíně",
    )
    expect(screen.getByRole("link", { name: "Deskovky v Karlíně" })).toHaveAttribute(
      "href",
      "/akce/e9",
    )
    expect(screen.getByText("So 7. 11. · 18:00")).toHaveAttribute(
      "dateTime",
      "2026-11-07T17:00:00.000Z",
    )
  })

  it.each([null, undefined])("nothing without a next event (%s)", async (none) => {
    await renderWithRouter(<NextEventLine nextEvent={none} />)

    expect(screen.queryByText(/Příště/)).not.toBeInTheDocument()
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
  })
})
