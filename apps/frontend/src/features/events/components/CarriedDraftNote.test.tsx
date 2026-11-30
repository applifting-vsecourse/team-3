import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { CarriedDraftNote } from "@/features/events/components/CarriedDraftNote"

describe("CarriedDraftNote", () => {
  it("keeps the live region mounted and empty without a note", () => {
    render(<CarriedDraftNote note={null} />)

    expect(screen.getByRole("status")).toBeEmptyDOMElement()
  })

  it("fills the already mounted region with the note", async () => {
    const { rerender } = render(<CarriedDraftNote note={null} />)
    const region = screen.getByRole("status")

    rerender(<CarriedDraftNote note="Vyplněné údaje zůstaly." />)

    expect(await screen.findByText("Vyplněné údaje zůstaly.")).toBe(region)
  })
})
