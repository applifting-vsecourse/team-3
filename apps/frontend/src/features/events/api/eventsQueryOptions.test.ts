import { describe, expect, it } from "vitest"

import { anEventDetail } from "@/features/events/test/anEvent"

import {
  eventDetailQueryOptions,
  eventParticipantsQueryOptions,
  eventsPath,
  eventsQueryOptions,
  LIVE_REFRESH_MS,
  similarEventsQueryOptions,
  toSearchParams,
} from "./eventsQueryOptions"

const none = { activityIds: [], categoryIds: [] }

describe("events requests of the quick picks (#250)", () => {
  it("a pick with personal parts goes to GET /api/home/events with them", () => {
    const filters = { ...none, interests: true, notJoined: true, capacity: "missing" as const }
    expect(eventsPath(filters)).toBe("home/events")
    expect(toSearchParams(filters).toString()).toBe(
      "capacity=missing&interests=true&notJoined=true",
    )
    expect(eventsPath({ ...none, wellRated: true })).toBe("home/events")
    expect(eventsPath(none)).toBe("events")
  })

  it("keeps each viewer's personal results apart, and sends no viewer", () => {
    const filters = { ...none, interests: true }
    expect(eventsQueryOptions({ ...filters, viewerId: "u1" }).queryKey).not.toEqual(
      eventsQueryOptions({ ...filters, viewerId: "u2" }).queryKey,
    )
    expect(toSearchParams({ ...filters, viewerId: "u1" }).has("viewerId")).toBe(false)
  })
})

describe("similar events (#351)", () => {
  it("keeps each viewer's answer apart: a group that blocked them leaves its events out", () => {
    expect(similarEventsQueryOptions("e1", "u1").queryKey).not.toEqual(
      similarEventsQueryOptions("e1", "u2").queryKey,
    )
    expect(similarEventsQueryOptions("e1", null).queryKey).not.toEqual(
      similarEventsQueryOptions("e2", null).queryKey,
    )
  })
})

// QA-A089: an old event's page asked again every 10 s forever
describe("asking again while waiting (#53)", () => {
  const intervalFor = (event: ReturnType<typeof anEventDetail>, isLive = false) => {
    const interval = eventDetailQueryOptions("e1", "u1", { isLive }).refetchInterval
    if (typeof interval !== "function") throw new Error("a function")
    return interval({ state: { status: "success", data: event } } as never)
  }
  const ahead = new Date(Date.now() + 86_400_000)
  const past = new Date(Date.now() - 86_400_000)

  it("a request waits only until the event starts", () => {
    expect(intervalFor(anEventDetail({ myParticipation: "pending", startsAt: ahead }))).toBe(
      LIVE_REFRESH_MS,
    )
    expect(
      intervalFor(anEventDetail({ myParticipation: "pending", startsAt: past, endsAt: null })),
    ).toBe(false)
  })

  it("the management's capacity until the event is over", () => {
    expect(intervalFor(anEventDetail({ canManage: true, startsAt: ahead }), true)).toBe(
      LIVE_REFRESH_MS,
    )
    expect(
      intervalFor(anEventDetail({ canManage: true, startsAt: past, endsAt: past }), true),
    ).toBe(false)
  })

  it("the participants once for an event over or cancelled", () => {
    expect(eventParticipantsQueryOptions("e1", "u1", true).refetchInterval).toBe(LIVE_REFRESH_MS)
    expect(eventParticipantsQueryOptions("e1", "u1", true, true).refetchInterval).toBe(false)
  })
})
