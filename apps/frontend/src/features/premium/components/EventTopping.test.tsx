import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { EventTopping } from "./EventTopping"

vi.mock("@/lib/api-client", () => ({ api: { get: vi.fn(), post: vi.fn() } }))

const now = new Date("2026-10-20T10:00:00Z")
const event = {
  id: "e1",
  organizer: { id: "org" },
  status: "published",
  visibility: "public",
  startsAt: new Date("2026-10-23T15:30:00Z"),
  isPromoted: false,
}

const renderTopping = (props: Partial<Parameters<typeof EventTopping>[0]> = {}) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <EventTopping
        event={event}
        viewerId="org"
        isOpen={false}
        onOpenChange={vi.fn()}
        now={now}
        isEnabled
        {...props}
      />
    </QueryClientProvider>,
  )

describe("EventTopping: who sees „Zviditelnit akci“ (#69, #104)", () => {
  it("the organizer of a published event ahead", () => {
    renderTopping()
    expect(screen.getByRole("button", { name: "Zviditelnit akci" })).toBeInTheDocument()
  })

  it.each(["members", "private"])(
    "a %s event has no „Topovat akci“: it never shows in the lists a topping lifts",
    (visibility) => {
      renderTopping({ event: { ...event, visibility } })
      expect(
        screen.queryByRole("button", { name: /Zviditelnit akci|Topováno/ }),
      ).not.toBeInTheDocument()
    },
  )

  it("a topped event says so on the button", () => {
    renderTopping({ event: { ...event, isPromoted: true } })
    expect(
      screen.getByRole("button", { name: "Zviditelnit akci · Topováno" }),
    ).toBeInTheDocument()
  })

  it.each([
    ["anyone else (a group's other admin too)", { viewerId: "admin" }],
    ["a visitor", { viewerId: null }],
    ["a cancelled event", { event: { ...event, status: "cancelled" } }],
    ["a started event", { now: new Date("2026-10-23T15:30:00Z") }],
    ["the paid plan switched off", { isEnabled: false }],
  ])("nobody else: %s", (_, props) => {
    renderTopping({ ...props, isOpen: true })
    expect(screen.queryByRole("button", { name: /Topov|Zviditelnit/ })).not.toBeInTheDocument()
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })
})
