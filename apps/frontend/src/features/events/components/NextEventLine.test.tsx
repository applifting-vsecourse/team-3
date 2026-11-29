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

  it.each([
    // winter time: 18:00 UTC is 19:00 in Prague
    ["2026-12-03T18:00:00.000Z", "Čt 3. 12. · 19:00"],
    // past midnight in Prague while still the day before in UTC: the Prague day counts
    ["2026-12-03T23:30:00.000Z", "Pá 4. 12. · 0:30"],
    // summer time: +2 h
    ["2027-06-10T17:00:00.000Z", "Čt 10. 6. · 19:00"],
  ])("the date is Prague time whatever the browser's zone (%s)", async (iso, shown) => {
    await renderWithRouter(<NextEventLine nextEvent={{ ...nextEvent, startsAt: new Date(iso) }} />)

    expect(screen.getByText(shown)).toHaveAttribute("dateTime", iso)
  })

  it.each([null, undefined])("nothing without a next event (%s)", async (none) => {
    await renderWithRouter(<NextEventLine nextEvent={none} />)

    expect(screen.queryByText(/Příště/)).not.toBeInTheDocument()
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
  })
})
