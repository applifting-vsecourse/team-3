import { describe, expect, it } from "vitest"

import { freedPlaceRule } from "./waitlistText"

const now = new Date("2027-01-02T12:00:00.000Z")

describe("freedPlaceRule", () => {
  it("who waits longest gets it by itself until a day before the start, then who joins first", () => {
    expect(
      freedPlaceRule({ approvalMode: "open", startsAt: new Date("2027-01-03T12:00:00.000Z") }, now),
    ).toBe("assigned")
    expect(
      freedPlaceRule({ approvalMode: "open", startsAt: new Date("2027-01-03T11:59:59.000Z") }, now),
    ).toBe("first")
  })

  it("with approval the organizer decides, however far the event is", () => {
    expect(
      freedPlaceRule(
        { approvalMode: "approval", startsAt: new Date("2027-02-01T12:00:00.000Z") },
        now,
      ),
    ).toBe("request")
  })
})
