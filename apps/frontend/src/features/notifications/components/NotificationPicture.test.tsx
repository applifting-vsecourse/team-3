import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { NotificationPicture } from "@/features/notifications/components/NotificationPicture"

const named = [{ text: "„Deskovky“", isStrong: true }]
const show = (type: string, parts = named) =>
  render(<NotificationPicture item={{ type, parts, person: null }} />).container

describe("NotificationPicture", () => {
  it("a person is their picture, not an icon", () => {
    const { container } = render(
      <NotificationPicture
        item={{
          type: "request_received",
          parts: named,
          person: { name: "Jana Nováková", photoKey: null },
        }}
      />,
    )
    expect(screen.getByText("JN")).toBeInTheDocument()
    expect(container.querySelector("svg")).toBeNull()
  })

  it.each([
    ["event_changed", "lucide-clock", false],
    ["event_message", "lucide-message-square-text", false],
    ["event_cancelled", "lucide-ban", true],
    ["event_hidden", "lucide-eye-off", true],
  ])("%s has its own icon, red when the thing is over", (type, icon, isEnd) => {
    const container = show(type)
    expect(container.querySelector("svg")).toHaveClass(icon)
    expect(container.querySelector(".text-destructive") !== null).toBe(isEnd)
  })

  it.each([
    "request_approved",
    "request_rejected",
    "request_expired",
    "participant_removed",
    "event_changed",
    "event_cancelled",
    "event_hidden",
    "event_hidden_organizer",
    "event_message",
    "event_rated",
    "event_promoted",
    "participant_rated",
    "participant_reminder",
    "organizer_reminder",
    "place_assigned",
    "place_freed",
    "group_announcement",
    "group_request_approved",
    "group_request_rejected",
    "group_admin_granted",
    "group_deactivated",
    "group_member_removed",
    "group_member_blocked",
  ])("%s, a kind without a person, isn't left with the general bell", (type) => {
    const icon = show(type).querySelector("svg")
    expect(icon).toBeInTheDocument()
    expect(icon).not.toHaveClass("lucide-bell")
  })

  it("a kind this build doesn't know and a sentence without names get the bell", () => {
    expect(show("something_new").querySelector("svg")).toHaveClass("lucide-bell")
    expect(
      show("event_cancelled", [{ text: "Akce byla zrušena.", isStrong: false }]).querySelector(
        "svg",
      ),
    ).toHaveClass("lucide-bell")
  })
})
