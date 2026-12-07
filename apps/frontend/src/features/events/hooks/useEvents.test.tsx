import type { ReactNode } from "react"
import { QueryClient, QueryClientProvider, useInfiniteQuery } from "@tanstack/react-query"
import { renderHook, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { eventPagesQueryOptions } from "@/features/events/api/eventsQueryOptions"
import { anEvent } from "@/features/events/test/anEvent"
import { firstOfEach } from "@/features/events/hooks/useEvents"

const get = vi.fn((_: string, { searchParams }: { searchParams: URLSearchParams }) => {
  const after = searchParams.get("after")
  return Promise.resolve({
    json: () => Promise.resolve([anEvent({ id: after ? "e2" : "e1" })]),
    headers: new Headers(after ? {} : { "X-Next-Cursor": "c1" }),
  })
})
vi.mock("@/lib/api-client", () => ({
  api: { get: (...args: Parameters<typeof get>) => get(...args) },
}))

describe("pages of the events list (#374)", () => {
  it("loads the next page with the same filters and the cursor, until there is none", async () => {
    const client = new QueryClient()
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
    const filters = { activityIds: ["a1"], categoryIds: [] }
    const { result } = renderHook(() => useInfiniteQuery(eventPagesQueryOptions(filters)), {
      wrapper,
    })
    await waitFor(() => expect(result.current.hasNextPage).toBe(true))

    await result.current.fetchNextPage()

    await waitFor(() => expect(result.current.hasNextPage).toBe(false))
    expect(result.current.data?.pages.flatMap((page) => page.events.map((e) => e.id))).toEqual([
      "e1",
      "e2",
    ])
    expect(get.mock.calls.map(([, options]) => options.searchParams.toString())).toEqual([
      "activityId=a1",
      "activityId=a1&after=c1",
    ])
  })
})

describe("firstOfEach (QA-A080)", () => {
  it("keeps each event once, where it came first, as it was there", () => {
    const top = { id: "e1", isPromoted: true }
    expect(
      firstOfEach([top, { id: "e2", isPromoted: false }, { id: "e1", isPromoted: false }]),
    ).toEqual([top, { id: "e2", isPromoted: false }])
  })
})
