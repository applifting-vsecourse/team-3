import type { ReactNode } from "react"
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { authKeys } from "@/lib/auth-keys"
import { useViewerId } from "@/lib/useViewerId"

describe("useViewerId (#80)", () => {
  it("follows the session, and an invalidated session is fetched again (review #710)", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const fetchSession = vi
      .fn()
      .mockResolvedValueOnce({ user: { id: "u1" } })
      .mockResolvedValueOnce(null)
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    // the app's own session query beside the cards' reader, as the header has it
    const { result } = renderHook(
      () => {
        useQuery({ queryKey: authKeys.session(), queryFn: fetchSession })
        return useViewerId()
      },
      { wrapper },
    )
    await waitFor(() => expect(result.current).toBe("u1"))

    // signing out invalidates it: it must fetch again, not fail for want of a queryFn
    await act(() => queryClient.invalidateQueries({ queryKey: authKeys.session() }))

    await waitFor(() => expect(result.current).toBeNull())
    expect(fetchSession).toHaveBeenCalledTimes(2)
    expect(queryClient.getQueryState(authKeys.session())?.status).toBe("success")
  })
})
