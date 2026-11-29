import { describe, expect, it } from "vitest"

import { shareNudge } from "./shareNudge"

const now = new Date("2026-11-29T10:00:00.000Z")
const later = new Date("2026-11-30T17:00:00.000Z")
const event = {
  status: "published" as const,
  myParticipation: "approved" as const,
  missingToMin: 2,
  startsAt: later,
}

describe("shareNudge (PO-06, #533)", () => {
  it("asks a participant to fill an event short of its minimum, in Czech plural forms", () => {
    expect(shareNudge(event, now)).toBe("Chybí 2 lidi – pošli odkaz kamarádům.")
    expect(shareNudge({ ...event, missingToMin: 1 }, now)).toBe(
      "Chybí 1 člověk – pošli odkaz kamarádům.",
    )
    expect(shareNudge({ ...event, missingToMin: 5 }, now)).toBe(
      "Chybí 5 lidí – pošli odkaz kamarádům.",
    )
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
})
