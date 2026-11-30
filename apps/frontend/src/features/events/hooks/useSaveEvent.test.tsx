import type { ReactNode } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { api } from "@/lib/api-client"
import type * as ApiClient from "@/lib/api-client"

import { useSaveEvent } from "@/features/events/hooks/useSaveEvent"
import { anEventDetail } from "@/features/events/test/anEvent"

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClient>()),
  api: { put: vi.fn(), delete: vi.fn() },
}))

const answer = (isSaved: boolean) =>
  ({
    json: () => Promise.resolve(JSON.parse(JSON.stringify(anEventDetail({ saved: isSaved })))),
  }) as never

const setup = () => {
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: 0 } } })
  const invalidate = vi.spyOn(queryClient, "invalidateQueries")
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  const { result } = renderHook(() => useSaveEvent("e1", "u9"), { wrapper })
  return { queryClient, invalidate, result }
}

describe("useSaveEvent (PO-07, #546)", () => {
  it("PUT saves, the answer replaces the cached detail and Uložené refetches", async () => {
    vi.mocked(api.put).mockReturnValue(answer(true))
    const { queryClient, invalidate, result } = setup()

    act(() => result.current.mutate(true))

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(api.put).toHaveBeenCalledWith("events/e1/saved")
    expect(queryClient.getQueryData(["events", "detail", "e1", "u9"])).toMatchObject({
      saved: true,
    })
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ["events", "list", "mine", "saved", "u9"],
    })
  })

  it("DELETE takes it back", async () => {
    vi.mocked(api.delete).mockReturnValue(answer(false))
    const { queryClient, result } = setup()

    act(() => result.current.mutate(false))

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(api.delete).toHaveBeenCalledWith("events/e1/saved")
    expect(queryClient.getQueryData(["events", "detail", "e1", "u9"])).toMatchObject({
      saved: false,
    })
  })
})
