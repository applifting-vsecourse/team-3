import { renderHook } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { anEventDetail } from "@/features/events/test/anEvent"

import { useParticipationCallbacks } from "./useParticipationCallbacks"

const { toast, join, leave, joinWaitlist, leaveWaitlist } = vi.hoisted(() => ({
  toast: { error: vi.fn(), info: vi.fn(), success: vi.fn() },
  join: vi.fn(),
  leave: vi.fn(),
  joinWaitlist: vi.fn(),
  leaveWaitlist: vi.fn(),
}))
vi.mock("sonner", () => ({ toast }))
vi.mock("@/features/events/hooks/useParticipation", () => ({
  useJoinEvent: () => ({ mutateAsync: join, isPending: false }),
  useLeaveEvent: () => ({ mutateAsync: leave, isPending: false }),
  useJoinWaitlist: () => ({ mutateAsync: joinWaitlist, isPending: false }),
  useLeaveWaitlist: () => ({ mutateAsync: leaveWaitlist, isPending: false }),
}))

const callbacks = () => renderHook(() => useParticipationCallbacks("a1", "jana")).result.current

describe("useParticipationCallbacks", () => {
  beforeEach(() => vi.resetAllMocks())

  it.each([
    ["pending" as const, "Žádost je odeslaná."],
    ["approved" as const, "Máš na akci místo."],
  ])("„Přijdu“ answered with %s says „%s“", async (myParticipation, message) => {
    const updated = anEventDetail({ myParticipation })
    join.mockResolvedValue(updated)

    await expect(callbacks().onJoin("Ahoj")).resolves.toBe(updated)

    expect(join).toHaveBeenCalledExactlyOnceWith("Ahoj")
    expect(toast.success).toHaveBeenCalledExactlyOnceWith(message)
  })

  it.each([
    ["pending" as const, "Žádost je stažená."],
    ["approved" as const, "Na akci už nejdeš."],
  ])("leaving as %s says „%s“", async (myParticipation, message) => {
    leave.mockResolvedValue(anEventDetail())

    await callbacks().onLeave(anEventDetail({ myParticipation }))

    expect(toast.success).toHaveBeenCalledExactlyOnceWith(message)
  })

  it("the waitlist says it waits, and that it no longer does", async () => {
    joinWaitlist.mockResolvedValue(anEventDetail())
    leaveWaitlist.mockResolvedValue(anEventDetail())

    await callbacks().waitlist.onJoin()
    expect(toast.success).toHaveBeenLastCalledWith("Čekáš na místo. Až se uvolní, dáme ti vědět.")
    await callbacks().waitlist.onLeave()
    expect(toast.success).toHaveBeenLastCalledWith("Na místo už nečekáš.")
  })

  it("„Nečekat na místo“ tapped after the place came says they have it", async () => {
    leaveWaitlist.mockResolvedValue(anEventDetail({ myParticipation: "approved" }))

    await callbacks().waitlist.onLeave()

    expect(toast.info).toHaveBeenCalledExactlyOnceWith(
      "Místo už máš. Když nemůžeš přijít, odhlas se.",
    )
    expect(toast.success).not.toHaveBeenCalled()
  })

  // swallowed, the refused „Přijdu“ would look like a success to the button
  it.each([
    ["onJoin", join, () => callbacks().onJoin()],
    ["onLeave", leave, () => callbacks().onLeave(anEventDetail())],
    ["waitlist.onJoin", joinWaitlist, () => callbacks().waitlist.onJoin()],
    ["waitlist.onLeave", leaveWaitlist, () => callbacks().waitlist.onLeave()],
  ])("a refused %s shows the API's message and throws it on", async (_, mutation, call) => {
    const refusal = new Error("Akce je plná.")
    mutation.mockRejectedValue(refusal)

    await expect(call()).rejects.toBe(refusal)

    expect(toast.error).toHaveBeenCalledExactlyOnceWith("Akce je plná.")
    expect(toast.success).not.toHaveBeenCalled()
  })
})
