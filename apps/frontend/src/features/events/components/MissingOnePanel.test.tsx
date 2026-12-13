import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { MissingOnePanel } from "@/features/events/components/MissingOnePanel"
import { anEvent } from "@/features/events/test/anEvent"

const now = new Date("2026-10-20T08:00:00.000Z")

describe("MissingOnePanel: a topped event (QA-A389)", () => {
  it("says „Topováno“, so the paid place never passes for the app's pick", async () => {
    await renderWithRouter(
      <MissingOnePanel
        event={{ ...anEvent(), missingToMin: 1, isPromoted: true }}
        now={now}
      />,
    )

    expect(screen.getByText("Topováno")).toBeInTheDocument()
  })

  it("an event not topped has no tag", async () => {
    await renderWithRouter(
      <MissingOnePanel
        event={{ ...anEvent(), missingToMin: 1, isPromoted: false }}
        now={now}
      />,
    )

    expect(screen.queryByText("Topováno")).toBeNull()
  })
})
