import { describe, expect, it } from "vitest"

import { shareNudge } from "./shareNudge"

const now = new Date("2026-11-29T10:00:00.000Z")
const later = new Date("2026-11-30T17:00:00.000Z")
const event = {
  status: "published" as const,
  myParticipation: "approved" as const,
  missingToMin: 2,
  startsAt: later,
  canManage: false,
}

describe("shareNudge (PO-06, #533)", () => {
  // the wording and its plural forms: occupancy.test.ts › shareNudgeLabel
  it("asks a participant to fill an event short of its minimum", () => {
    expect(shareNudge(event, now)).toBe("Chybí 2 lidi – pošli odkaz kamarádům.")
  })

  it("says nothing once the minimum is reached", () => {
    expect(shareNudge({ ...event, missingToMin: 0 }, now)).toBeNull()
  })

  it("only for a place: not for a request, a visitor or someone removed", () => {
    expect(shareNudge({ ...event, myParticipation: "pending" }, now)).toBeNull()
    expect(shareNudge({ ...event, myParticipation: null }, now)).toBeNull()
    expect(shareNudge({ ...event, myParticipation: "removed" }, now)).toBeNull()
  })

  it("not on a cancelled or hidden event, nor once it has started", () => {
    expect(shareNudge({ ...event, status: "cancelled" }, now)).toBeNull()
    expect(shareNudge({ ...event, status: "hidden" }, now)).toBeNull()
    expect(shareNudge(event, later)).toBeNull()
  })

  // the organizer signed up for their own event below its minimum: their action (#557) is the
  // main „Sdílet odkaz“ already, the nudge would be a second one
  it("not for who manages the event", () => {
    expect(shareNudge({ ...event, canManage: true }, now)).toBeNull()
  })
})
