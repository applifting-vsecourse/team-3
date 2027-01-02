import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import { anEventDetail } from "@/features/events/test/anEvent"

import { EventActions, EventCancelSection, EventEditButton } from "./EventActions"

// before anEventDetail's start (Fri 23. 10. 2026, 17:30)
const now = new Date("2026-10-22T08:00:00.000Z")

// the three places of the detail together: the band, the panel and the bottom (N39)
const renderActions = async (
  overrides: Partial<EventDetail>,
  handlers: { onUnhide?: () => void } = {},
) => {
  const event = anEventDetail(overrides)
  return renderWithRouter(
    <>
      <EventEditButton
        event={event}
        now={now}
      />
      <EventActions
        event={event}
        isModerating={false}
        onHide={() => Promise.resolve()}
        onUnhide={handlers.onUnhide ?? (() => undefined)}
        now={now}
      />
      <EventCancelSection
        event={event}
        isCancelling={false}
        onCancel={() => Promise.resolve()}
        now={now}
      />
    </>,
  )
}

const buttonNames = () =>
  screen.queryAllByRole("button").map((button) => button.textContent?.trim())

describe("EventActions", () => {
  it("anybody else gets nothing", async () => {
    await renderActions({})

    expect(screen.queryByRole("link", { name: "Upravit akci" })).not.toBeInTheDocument()
    expect(buttonNames()).toEqual([])
  })

  it("„Upravit akci“ is outlined beside „Promovat akci“, the one prominent button", async () => {
    await renderWithRouter(
      <EventEditButton
        event={anEventDetail({ canManage: true, canEdit: true })}
        now={now}
      />,
    )

    expect(screen.getByRole("link", { name: "Upravit akci" })).toHaveAttribute(
      "data-variant",
      "outline",
    )
  })

  it("the organizer edits and cancels, and does not deactivate", async () => {
    await renderActions({ canManage: true, canEdit: true })

    expect(screen.getByRole("link", { name: "Upravit akci" })).toHaveAttribute(
      "href",
      "/akce/e1/upravit",
    )
    expect(buttonNames()).toEqual(["Zrušit akci"])
    const notice =
      "Akce zmizí ze seznamu a z mapy. Kdo má k akci přístup, uvidí přes odkaz i tvůj důvod zrušení."
    const section = screen.getByRole("region", { name: "Zrušit akci" })
    expect(section).toHaveTextContent(notice)
    expect(section).not.toHaveTextContent("se štítkem")

    await userEvent.click(screen.getByRole("button", { name: "Zrušit akci" }))
    expect(screen.getByRole("dialog", { name: "Zrušit akci?" })).toHaveAccessibleDescription(
      `${notice} Upozornění dostanou přihlášení i ti, kdo si akci uložili nebo čekají na schválení či volné místo.`,
    )
  })

  it("the organizer repeats the event, a past one too (PO-11)", async () => {
    await renderActions({
      canManage: true,
      canEdit: true,
      startsAt: new Date("2026-10-01T15:30:00.000Z"),
    })

    expect(screen.queryByRole("link", { name: "Upravit akci" })).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Zopakovat akci" })).toHaveAttribute(
      "href",
      "/akce/nova?z=e1",
    )
  })

  it("nobody repeats an event they don't manage", async () => {
    await renderActions({ canEdit: true, canModerate: true })

    expect(screen.queryByRole("link", { name: "Zopakovat akci" })).not.toBeInTheDocument()
  })

  describe("the superadmin (#308)", () => {
    const admin = { canEdit: true, canModerate: true }

    it("edits and deactivates a published event, and does not cancel it", async () => {
      await renderActions(admin)

      expect(screen.getByRole("link", { name: "Upravit akci" })).toBeInTheDocument()
      expect(buttonNames()).toEqual(["Deaktivovat"])
    })

    it("restores a deactivated event, which is not edited before", async () => {
      const onUnhide = vi.fn()
      await renderActions({ ...admin, status: "hidden" }, { onUnhide })

      expect(screen.queryByRole("link", { name: "Upravit akci" })).not.toBeInTheDocument()
      await userEvent.click(screen.getByRole("button", { name: "Obnovit" }))
      expect(onUnhide).toHaveBeenCalled()
    })

    it("does not restore an event of a deactivated group alone (review #706)", async () => {
      await renderActions({ ...admin, status: "hidden", hiddenWithGroup: true })

      expect(screen.queryByRole("button", { name: "Obnovit" })).not.toBeInTheDocument()
    })

    it("deactivates a past event too, without editing it", async () => {
      await renderActions({ ...admin, startsAt: new Date("2026-10-01T15:30:00.000Z") })

      expect(screen.queryByRole("link", { name: "Upravit akci" })).not.toBeInTheDocument()
      expect(buttonNames()).toEqual(["Deaktivovat"])
    })

    it("a cancelled event stays cancelled: nothing to do", async () => {
      await renderActions({ ...admin, status: "cancelled" })

      expect(screen.queryByRole("link", { name: "Upravit akci" })).not.toBeInTheDocument()
      expect(buttonNames()).toEqual([])
    })

    it("the superadmin's own event: edit, cancel and deactivate", async () => {
      await renderActions({ ...admin, canManage: true })

      // „Deaktivovat“ in the panel, „Zrušit akci“ at the bottom (N39)
      expect(buttonNames()).toEqual(["Deaktivovat", "Zrušit akci"])
    })
  })
})
