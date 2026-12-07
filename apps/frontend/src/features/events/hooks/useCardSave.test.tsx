import type { ReactNode } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { api } from "@/lib/api-client"
import type * as ApiClient from "@/lib/api-client"
import { authKeys } from "@/lib/auth-keys"

import { eventKeys } from "@/features/events/api/eventsQueryOptions"
import { useCardSave } from "@/features/events/hooks/useCardSave"
import { anEvent, anEventDetail } from "@/features/events/test/anEvent"

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClient>()),
  api: { get: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const json = (body: unknown) => ({ json: () => Promise.resolve(body) }) as never

// the fixture starts Fri 23. 10. 2026: a week ahead of the real clock it is still to come
const ahead = anEvent({ id: "e1", startsAt: new Date(Date.now() + 7 * 24 * 3600 * 1000) })
const over = anEvent({ id: "e2", startsAt: new Date("2026-01-10T16:00:00.000Z") })

const setup = (event: Parameters<typeof useCardSave>[0], viewerId: string | null) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: 0 }, mutations: { retry: 0 } },
  })
  queryClient.setQueryData(authKeys.session(), viewerId ? { user: { id: viewerId } } : null)
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  const { result } = renderHook(() => useCardSave(event), { wrapper })
  return { queryClient, result }
}

describe("useCardSave: the bookmark on a card (#80)", () => {
  beforeEach(() => vi.mocked(api.get).mockReset())

  it("a visitor gets none, and nothing is asked", () => {
    const { result } = setup(ahead, null)

    expect(result.current).toBeNull()
    expect(api.get).not.toHaveBeenCalled()
  })

  it("a signed-in viewer gets it for an event still ahead, lit when saved", async () => {
    vi.mocked(api.get).mockReturnValue(json(["e1"]))
    const { result } = setup(ahead, "u9")

    await waitFor(() => expect(result.current).not.toBeNull())
    expect(api.get).toHaveBeenCalledWith("me/events/saved-ids")
    expect(result.current?.isSaved).toBe(true)
  })

  it("an event that is over can't be saved any more, a saved one can still be taken back", async () => {
    vi.mocked(api.get).mockReturnValue(json([]))
    const notSaved = setup(over, "u9")
    await waitFor(() => expect(api.get).toHaveBeenCalled())
    expect(notSaved.result.current).toBeNull()

    vi.mocked(api.get).mockReturnValue(json(["e2"]))
    const saved = setup(over, "u9")
    await waitFor(() => expect(saved.result.current?.isSaved).toBe(true))
  })

  it("saving lights every card of the event at once", async () => {
    vi.mocked(api.get).mockReturnValue(json([]))
    vi.mocked(api.put).mockReturnValue(
      json(JSON.parse(JSON.stringify(anEventDetail({ id: "e1", saved: true })))),
    )
    const { queryClient, result } = setup(ahead, "u9")
    await waitFor(() => expect(result.current?.isSaved).toBe(false))

    act(() => result.current?.onSavedChange(true))

    await waitFor(() => expect(result.current?.isSaved).toBe(true))
    expect(api.put).toHaveBeenCalledWith("events/e1/saved")
    expect(queryClient.getQueryData(eventKeys.savedIds("u9"))).toEqual(["e1"])
  })
})
