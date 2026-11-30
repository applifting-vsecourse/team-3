import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { RepeatEventButton } from "@/features/events/components/RepeatEventButton"

describe("RepeatEventButton", () => {
  it("opens the new-event form as a copy of the event (PO-11)", async () => {
    await renderWithRouter(<RepeatEventButton eventId="e1" />)

    expect(screen.getByRole("link", { name: "Zopakovat akci" })).toHaveAttribute(
      "href",
      "/akce/nova?z=e1",
    )
  })
})
