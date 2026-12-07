import type { ReactNode } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"
import { toast } from "sonner"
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
const detail = (id: string, isSaved: boolean) =>
  json(JSON.parse(JSON.stringify(anEventDetail({ id, saved: isSaved }))))

const ahead = anEvent({ id: "e1", startsAt: new Date(Date.now() + 7 * 24 * 3600 * 1000) })
const over = anEvent({ id: "e2", startsAt: new Date("2026-01-10T16:00:00.000Z") })
const cancelled = { ...ahead, id: "e3", status: "cancelled" as const }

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

const loaded = (result: { current: ReturnType<typeof useCardSave> }) =>
  waitFor(() => expect(api.get).toHaveBeenCalled()).then(() =>
    waitFor(() => expect(result.current?.isPending ?? false).toBe(false)),
  )

describe("useCardSave: the bookmark on a card (#80)", () => {
  beforeEach(() => vi.clearAllMocks())

  it("a visitor gets none, and nothing is asked", () => {
    const { result } = setup(ahead, null)

    expect(result.current).toBeNull()
    expect(api.get).not.toHaveBeenCalled()
  })

  it("keeps its place, disabled, while the saved ones load, so the titles don't reflow", () => {
    vi.mocked(api.get).mockReturnValue(new Promise(() => undefined) as never)
    const { result } = setup(ahead, "u9")

    expect(result.current).toMatchObject({ isSaved: false, isPending: true })
  })

  it("a signed-in viewer gets it for an event still ahead, lit when saved", async () => {
    vi.mocked(api.get).mockReturnValue(json(["e1"]))
    const { result } = setup(ahead, "u9")

    await waitFor(() => expect(result.current?.isSaved).toBe(true))
    expect(api.get).toHaveBeenCalledWith("me/events/saved-ids")
  })

  it("over or cancelled can't be saved any more, a saved one can still be taken back", async () => {
    vi.mocked(api.get).mockReturnValue(json([]))
    const pastNotSaved = setup(over, "u9")
    await waitFor(() => expect(pastNotSaved.result.current).toBeNull())
    const cancelledNotSaved = setup(cancelled, "u9")
    await waitFor(() => expect(cancelledNotSaved.result.current).toBeNull())

    vi.mocked(api.get).mockReturnValue(json(["e2", "e3"]))
    const pastSaved = setup(over, "u9")
    await waitFor(() => expect(pastSaved.result.current?.isSaved).toBe(true))
    const cancelledSaved = setup(cancelled, "u9")
    await waitFor(() => expect(cancelledSaved.result.current?.isSaved).toBe(true))
  })

  it("taking back a past one leaves the bookmark where the focus is, unpressed (review #710)", async () => {
    vi.mocked(api.get).mockReturnValue(json(["e2"]))
    vi.mocked(api.delete).mockReturnValue(detail("e2", false))
    const { result } = setup(over, "u9")
    await waitFor(() => expect(result.current?.isSaved).toBe(true))

    act(() => result.current?.onSavedChange(false))

    await waitFor(() => expect(result.current?.isSaved).toBe(false))
    expect(result.current).not.toBeNull()
    expect(toast.success).toHaveBeenCalledWith("Akce už není mezi uloženými.")
  })

  it("saving lights every card of the event at once", async () => {
    vi.mocked(api.get).mockReturnValue(json([]))
    vi.mocked(api.put).mockReturnValue(detail("e1", true))
    const { queryClient, result } = setup(ahead, "u9")
    await loaded(result)

    act(() => result.current?.onSavedChange(true))

    await waitFor(() => expect(result.current?.isSaved).toBe(true))
    expect(api.put).toHaveBeenCalledWith("events/e1/saved")
    expect(queryClient.getQueryData(eventKeys.savedIds("u9"))).toEqual(["e1"])
  })

  it("a refusal says why, in the API's words", async () => {
    vi.mocked(api.get).mockReturnValue(json([]))
    vi.mocked(api.put).mockReturnValue({
      json: () => Promise.reject(new Error("Zrušenou akci uložit nejde.")),
    } as never)
    const { result } = setup(ahead, "u9")
    await loaded(result)

    act(() => result.current?.onSavedChange(true))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Zrušenou akci uložit nejde."))
  })
})
