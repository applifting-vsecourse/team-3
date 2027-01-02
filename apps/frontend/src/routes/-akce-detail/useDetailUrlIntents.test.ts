import { renderHook, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { EventDetail } from "@/features/events/api/eventSchemas"

import { useDetailUrlIntents } from "./useDetailUrlIntents"

const { navigate, toast } = vi.hoisted(() => ({
  navigate: vi.fn(() => Promise.resolve()),
  toast: { error: vi.fn(), success: vi.fn() },
}))
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => navigate }))
vi.mock("sonner", () => ({ toast }))

const DAY_MS = 24 * 60 * 60 * 1000
const event = (changes: Partial<EventDetail> = {}) =>
  ({
    isFull: true,
    isOnWaitlist: false,
    myParticipation: null,
    approvalMode: "open",
    startsAt: new Date(Date.now() + 7 * DAY_MS),
    ...changes,
  }) as EventDetail

type Options = Parameters<typeof useDetailUrlIntents>[0]
const show = (changes: Partial<Options>) => {
  const joinWaitlist = vi.fn(() => Promise.resolve())
  const options: Options = {
    eventId: "a1",
    viewerId: "jana",
    event: event(),
    isSignInRequired: false,
    search: {},
    joinWaitlist,
    ...changes,
  }
  const { rerender } = renderHook((props: Options) => useDetailUrlIntents(props), {
    initialProps: options,
  })
  return { joinWaitlist, again: (next: Partial<Options>) => rerender({ ...options, ...next }) }
}

describe("useDetailUrlIntents", () => {
  beforeEach(() => vi.clearAllMocks())

  it("`?cekat=1` joins the waitlist once and leaves the address", async () => {
    const { joinWaitlist, again } = show({ search: { cekat: 1 } })
    again({ event: event(), search: { cekat: 1 } })

    expect(joinWaitlist).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1))
    expect(toast.success).toHaveBeenCalledWith(
      "Čekáš na místo. Až budeš na řadě, dostaneš ho automaticky.",
    )
    expect(navigate).toHaveBeenCalledTimes(1)
    const [{ search }] = navigate.mock.calls[0] as unknown as [{ search: (prev: object) => object }]
    expect(search({ cekat: 1, topovat: 1 })).toEqual({ cekat: undefined, topovat: 1 })
  })

  it.each([
    ["a place got free", { isFull: false }],
    ["already waiting", { isOnWaitlist: true }],
    ["already going", { myParticipation: "approved" as const }],
  ])("`?cekat=1` doesn't join when %s, only leaves the address", (_, changes) => {
    const { joinWaitlist } = show({ search: { cekat: 1 }, event: event(changes) })
    expect(joinWaitlist).not.toHaveBeenCalled()
    expect(navigate).toHaveBeenCalledTimes(1)
  })

  it("`?cekat=1` on an event with approval promises only the news", async () => {
    show({ search: { cekat: 1 }, event: event({ approvalMode: "approval" }) })
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Čekáš na místo. Až se uvolní, dáme ti vědět."),
    )
  })

  it("`?cekat=1` waits for the session and the event", () => {
    const { joinWaitlist, again } = show({ search: { cekat: 1 }, viewerId: undefined })
    expect(joinWaitlist).not.toHaveBeenCalled()
    again({ viewerId: "jana", search: { cekat: 1 } })
    expect(joinWaitlist).toHaveBeenCalledTimes(1)
  })

  it("a refused waitlist says why", async () => {
    show({ search: { cekat: 1 }, joinWaitlist: () => Promise.reject(new Error("Akce už začala.")) })
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Akce už začala."))
  })

  it("a members-only event sends a visitor to the login once, and back to the event", () => {
    const { again } = show({ viewerId: null, event: undefined, isSignInRequired: true })
    again({ viewerId: null, event: undefined, isSignInRequired: true })
    expect(navigate).toHaveBeenCalledTimes(1)
    expect(navigate).toHaveBeenCalledWith({
      to: "/login",
      search: { from: "/akce/a1" },
      replace: true,
    })
  })
})
