import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { pinHtml } from "@/components/map/mapPin"
import { renderWithRouter } from "@/test/renderWithRouter"

import { EventCard } from "@/features/events/components/EventCard"
import { toPin } from "@/features/events/components/EventsMap"
import { anEvent } from "@/features/events/test/anEvent"

describe("a topped event (#69)", () => {
  it.each(["row", "grid", "responsive"] as const)(
    "the %s card says „Topováno“ in its properties line, after the title (N43)",
    async (variant) => {
      await renderWithRouter(
        <EventCard
          event={anEvent({ isPromoted: true })}
          variant={variant}
        />,
      )

      const tag = screen.getByText("Topováno")
      expect(tag.closest("[data-slot=event-properties]")).toHaveAttribute(
        "data-slot",
        "event-properties",
      )
      expect(tag.querySelector("svg")).toHaveAttribute("aria-hidden")
      const title = screen.getByRole("heading")
      expect(title.compareDocumentPosition(tag) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    },
  )

  it("an event that isn't topped, or is cancelled, has no label", async () => {
    await renderWithRouter(<EventCard event={anEvent()} />)
    expect(screen.queryByText("Topováno")).not.toBeInTheDocument()

    await renderWithRouter(
      <EventCard event={{ ...anEvent({ isPromoted: true }), status: "cancelled" }} />,
    )
    expect(screen.queryByText("Topováno")).not.toBeInTheDocument()
  })

  it("its pin carries the topped mark and says so in its label", () => {
    const pin = toPin(anEvent({ title: "Florbal", isPromoted: true }))
    expect(pin).toMatchObject({ isPromoted: true, label: "Florbal · topováno" })
    expect(pinHtml("default", undefined, { isPromoted: true })).toContain("bg-foreground")
    expect(pinHtml("default")).not.toContain("size-4 items-center")
    // tokens only, never a colour value (DESIGN.md › Colour)
    expect(pinHtml("highlighted", "x", { isPromoted: true })).not.toMatch(/#[0-9a-f]{3,6}\b|rgb\(/i)
  })
})
