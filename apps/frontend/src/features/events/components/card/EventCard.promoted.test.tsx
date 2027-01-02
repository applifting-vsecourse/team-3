import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { pinHtml } from "@/components/map/mapPin"
import { renderWithRouter } from "@/test/renderWithRouter"

import { toPin } from "@/features/events/components/list/EventsMap"
import { anEvent } from "@/features/events/test/anEvent"

import { EventCard } from "./EventCard"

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

describe("my own topped and promoted event (Pořádám)", () => {
  const promotedUntil = new Date("2026-10-25T10:00:00.000Z")
  const recommendedUntil = new Date("2026-10-23T10:00:00.000Z")

  it("says until when, both under each other, instead of the label without a date", async () => {
    await renderWithRouter(
      <EventCard
        event={{ ...anEvent({ isPromoted: true }), promotedUntil, recommendedUntil }}
        variant="responsive"
      />,
    )

    const promoted = screen.getByText("Promováno do 23. 10.")
    const topped = screen.getByText("Topováno do 25. 10.")
    expect(promoted.compareDocumentPosition(topped)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(screen.queryByText("Topováno")).not.toBeInTheDocument()
  })

  it("only what runs", async () => {
    await renderWithRouter(
      <EventCard
        event={{ ...anEvent({ isPromoted: true }), promotedUntil, recommendedUntil: null }}
      />,
    )

    expect(screen.getByText("Topováno do 25. 10.")).toBeInTheDocument()
    expect(screen.queryByText(/Promováno/)).not.toBeInTheDocument()
  })
})
