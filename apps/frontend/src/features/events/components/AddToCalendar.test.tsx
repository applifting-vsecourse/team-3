import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { AddToCalendar } from "@/features/events/components/AddToCalendar"
import { anEventDetail } from "@/features/events/test/anEvent"

// jsdom has no object URLs: each test that downloads sets its own
const original = Object.getOwnPropertyDescriptors(URL)
afterEach(() => {
  vi.restoreAllMocks()
  Object.defineProperties(URL, {
    createObjectURL: original.createObjectURL ?? {
      value: undefined,
      configurable: true,
      writable: true,
    },
    revokeObjectURL: original.revokeObjectURL ?? {
      value: undefined,
      configurable: true,
      writable: true,
    },
  })
})

describe("AddToCalendar (PO-05)", () => {
  it("downloads an .ics file of the event", async () => {
    const toUrl = vi.fn((_blob: Blob) => "blob:ics")
    URL.createObjectURL = toUrl
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined)
    const event = anEventDetail()
    render(<AddToCalendar event={event} />)

    await userEvent.click(screen.getByRole("button", { name: "Přidat do kalendáře" }))
    await userEvent.click(screen.getByRole("menuitem", { name: /\.ics/ }))

    expect(click).toHaveBeenCalledOnce()
    const link = click.mock.contexts[0] as HTMLAnchorElement
    expect(link.download).toMatch(/\.ics$/)
    const blob = toUrl.mock.calls[0]![0]
    expect(blob.type).toBe("text/calendar;charset=utf-8")
    const ics = await blob.text()
    expect(ics).toContain("BEGIN:VEVENT")
    expect(ics).toContain(`URL:${window.location.origin}/akce/${event.id}`)
  })

  it("links to Google Calendar in a new window and says changes don't follow", async () => {
    render(<AddToCalendar event={anEventDetail()} />)

    await userEvent.click(screen.getByRole("button", { name: "Přidat do kalendáře" }))

    const google = screen.getByRole("menuitem", {
      name: "Google Kalendář (otevře se v novém panelu)",
    })
    expect(google).toHaveAttribute(
      "href",
      expect.stringMatching(/^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE&/),
    )
    expect(google).toHaveAttribute("target", "_blank")
    expect(
      screen.getByText("Pozdější změny akce se do kalendáře samy nepromítnou."),
    ).toBeInTheDocument()
  })

  it("is the primary button for who goes, an outline one for anyone else", () => {
    const { rerender } = render(<AddToCalendar event={anEventDetail()} />)
    expect(screen.getByRole("button", { name: "Přidat do kalendáře" })).toHaveAttribute(
      "data-variant",
      "outline",
    )

    rerender(
      <AddToCalendar
        event={anEventDetail()}
        isProminent
      />,
    )
    expect(screen.getByRole("button", { name: "Přidat do kalendáře" })).toHaveAttribute(
      "data-variant",
      "default",
    )
  })
})
