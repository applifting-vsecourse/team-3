import { renderHook } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { EventDetail } from "@/features/events/api/eventSchemas"

import { usePromotionPlace } from "./usePromotionPlace"

vi.mock("@/config/env", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  isPremiumEnabled: true,
}))

const eventMissing = (missingToMin: number) =>
  ({
    organizer: { id: "me" },
    status: "published",
    visibility: "public",
    startsAt: new Date(Date.now() + 86_400_000),
    missingToMin,
    recommendedUntil: null,
  }) as unknown as EventDetail

type Props = { event: EventDetail | undefined; isOpen: boolean }
const render = (initialProps: Props) =>
  renderHook(
    ({ event, isOpen }: Props) =>
      usePromotionPlace(event, "me", { propagovat: isOpen ? 1 : undefined }),
    { initialProps },
  )

describe("usePromotionPlace", () => {
  it("holds while the dialog is open, though the last one missing joins", () => {
    const { result, rerender } = render({ event: eventMissing(1), isOpen: false })
    expect(result.current).toBe(true)
    rerender({ event: eventMissing(1), isOpen: true })
    rerender({ event: eventMissing(0), isOpen: true })
    expect(result.current).toBe(true)

    rerender({ event: eventMissing(0), isOpen: false })
    expect(result.current).toBe(false)
  })

  it("waits for approvals to load and keeps the open dialog in place as requests arrive", () => {
    const event = { ...eventMissing(2), approvalMode: "approval" as const }
    type RequestState = { count?: number; isOpen: boolean }
    const initialProps: RequestState = { isOpen: false }
    const { result, rerender } = renderHook(
      ({ count, isOpen }: RequestState) =>
        usePromotionPlace(event, "me", { propagovat: isOpen ? 1 : undefined }, count),
      { initialProps },
    )
    expect(result.current).toBe(false)
    rerender({ count: 1, isOpen: false })
    expect(result.current).toBe(true)
    rerender({ count: 2, isOpen: true })
    expect(result.current).toBe(true)
    rerender({ count: 2, isOpen: false })
    expect(result.current).toBe(false)
  })

  it("opened by a link: takes the event's answer once it loads", () => {
    const { result, rerender } = render({ event: undefined, isOpen: true })
    expect(result.current).toBe(false)
    rerender({ event: eventMissing(1), isOpen: true })
    expect(result.current).toBe(true)
  })
})
