import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { EventDetailView } from "@/features/events/components/EventDetailView"
import { anEventDetail } from "@/features/events/test/anEvent"

const stubDesktop = (isDesktop: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: isDesktop,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))

// PO-07, #546: „Uložit akci“ beside sharing, where the page offers it
describe("EventDetailView: Uložit akci", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-10-23T08:00:00.000Z"))
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it.each([
    ["desktop: in the panel beside „Sdílet odkaz“", true, "Sdílet odkaz"],
    ["phone: in the top bar beside „Sdílet“", false, "Sdílet"],
  ])("%s", async (_where, isDesktop, shareName) => {
    stubDesktop(isDesktop)
    const onSavedChange = vi.fn()

    await renderWithRouter(
      <EventDetailView
        event={anEventDetail()}
        save={{ isSaved: false, isPending: false, onSavedChange }}
      />,
    )

    const toggle = screen.getByRole("button", { name: "Uložit akci" })
    expect(toggle).toHaveAttribute("aria-pressed", "false")
    // the two sit side by side
    expect(toggle.parentElement).toContainElement(screen.getByRole("button", { name: shareName }))
    await userEvent.click(toggle)
    expect(onSavedChange).toHaveBeenCalledWith(true)
  })

  it("shows it pressed for a saved event", async () => {
    stubDesktop(true)

    await renderWithRouter(
      <EventDetailView
        event={anEventDetail({ saved: true })}
        save={{ isSaved: true, isPending: false, onSavedChange: vi.fn() }}
      />,
    )

    expect(screen.getByRole("button", { name: "Uložit akci" })).toHaveAttribute(
      "aria-pressed",
      "true",
    )
  })

  it("without the page's offer (a visitor) there is none", async () => {
    stubDesktop(true)

    await renderWithRouter(<EventDetailView event={anEventDetail({ viewerSignedIn: false })} />)

    expect(screen.queryByRole("button", { name: "Uložit akci" })).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Sdílet odkaz" })).toBeInTheDocument()
  })
})
