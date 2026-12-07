import { describe, expect, it } from "vitest"

import { aMyEvent, anEventDetail } from "@/features/events/test/anEvent"

import { savedSections, savedStatus } from "./myEvents"
import { canSaveEvent } from "./savedEvents"

// the fixture starts Fri 23. 10. 2026, 17:30 Prague time
const before = new Date("2026-10-22T10:00:00.000Z")
const after = new Date("2026-10-25T10:00:00.000Z")
const signedIn = { isSignedIn: true, isOutsideGroup: false }

describe("canSaveEvent (PO-07, #546)", () => {
  it("offers saving an upcoming published event to a signed-in viewer", () => {
    expect(canSaveEvent(anEventDetail(), signedIn, before)).toBe(true)
  })

  it("not to a visitor, nor to the superadmin outside a members-only event's group", () => {
    expect(
      canSaveEvent(anEventDetail(), { isSignedIn: false, isOutsideGroup: false }, before),
    ).toBe(false)
    expect(canSaveEvent(anEventDetail(), { isSignedIn: true, isOutsideGroup: true }, before)).toBe(
      false,
    )
  })

  it("not a cancelled, deactivated or past event: the API would refuse it", () => {
    expect(canSaveEvent(anEventDetail({ status: "cancelled" }), signedIn, before)).toBe(false)
    expect(canSaveEvent(anEventDetail({ status: "hidden" }), signedIn, before)).toBe(false)
    expect(canSaveEvent(anEventDetail(), signedIn, after)).toBe(false)
  })

  it("one already saved can always be taken back", () => {
    expect(canSaveEvent(anEventDetail({ status: "cancelled", saved: true }), signedIn, after)).toBe(
      true,
    )
  })
})

describe("savedStatus (PO-07, #546)", () => {
  it("leaves the occupancy to the card while I have no place", () => {
    expect(savedStatus(aMyEvent({ myParticipation: null }), before)).toBeUndefined()
  })

  it("says „Jdu“ / „Čeká na schválení“ when I have a place or a request after all", () => {
    // „Jdu · koná se“ / „Jdu · chybí N do minima“ as in Přihlášen (#538)
    expect(savedStatus(aMyEvent({ myParticipation: "approved" }), before)).toEqual({
      kind: "going",
      missing: 0,
    })
    expect(savedStatus(aMyEvent({ myParticipation: "pending" }), before)).toEqual({
      kind: "pending",
    })
  })

  it("„Probíhá“ once it runs (#272)", () => {
    expect(
      savedStatus(aMyEvent({ myParticipation: null }), new Date("2026-10-23T16:00:00.000Z")),
    ).toEqual({ kind: "in-progress" })
  })
})

describe("Uložené keep past and cancelled events, apart (#80, decided 7. 12.)", () => {
  it("a cancelled one says „Zrušeno“, one that is over whether it took place", () => {
    expect(savedStatus(aMyEvent({ status: "cancelled" }), before)).toEqual({ kind: "cancelled" })
    expect(savedStatus(aMyEvent({ missingToMin: 0 }), after)).toEqual({ kind: "past" })
    expect(savedStatus(aMyEvent({ missingToMin: 2 }), after)).toEqual({ kind: "not-held" })
  })

  it("splits what is still ahead from what is over or cancelled", () => {
    const ahead = aMyEvent({ id: "ahead" })
    const cancelled = aMyEvent({ id: "cancelled", status: "cancelled" })
    const over = aMyEvent({ id: "over", startsAt: new Date("2026-10-20T16:00:00.000Z") })

    const sections = savedSections([ahead, cancelled, over], before)

    expect(sections.ahead.map((event) => event.id)).toEqual(["ahead"])
    expect(sections.gone.map((event) => event.id)).toEqual(["cancelled", "over"])
  })
})
