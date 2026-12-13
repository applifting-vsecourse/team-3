import type { ReactNode } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { api } from "@/lib/api-client"
import type * as ApiClient from "@/lib/api-client"

import { groupKeys } from "@/features/groups/api/groupsQueryOptions"
import {
  useDeactivateGroup,
  useJoinGroup,
  useLeaveGroup,
  useTransferAdmin,
} from "@/features/groups/hooks/useGroupMutations"

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClient>()),
  api: { post: vi.fn() },
}))

describe("joining or leaving a group", () => {
  const run = async (useMutationHook: typeof useJoinGroup | typeof useLeaveGroup) => {
    vi.mocked(api.post).mockReturnValue({ json: () => Promise.resolve({}) } as never)
    const queryClient = new QueryClient()
    const invalidate = vi.spyOn(queryClient, "invalidateQueries")
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useMutationHook("g1"), { wrapper })
    await act(() => result.current.mutateAsync(undefined))
    return invalidate
  }

  it("joining refreshes the landing page's „Tyhle skupiny rozšiřují partu“", async () => {
    expect(await run(useJoinGroup)).toHaveBeenCalledWith({
      queryKey: ["events", "list", "home"],
    })
  })

  it("joining refreshes „Podobné akce“: a member gets the group's members-only events there (#351)", async () => {
    expect(await run(useJoinGroup)).toHaveBeenCalledWith({
      queryKey: ["events", "list", "similar"],
    })
  })

  it("leaving refreshes every event query, the landing page too: the places on members-only events go with it (#266)", async () => {
    // Moje akce › Přihlášen and the event pages are under it
    expect(await run(useLeaveGroup)).toHaveBeenCalledWith({ queryKey: ["events"] })
  })
})

describe("deactivating a group", () => {
  it("refreshes the group, but not its members: the management being left would get a 409 (#304)", async () => {
    vi.mocked(api.post).mockResolvedValue(undefined as never)
    const queryClient = new QueryClient()
    queryClient.setQueryData(groupKeys.detail("g1"), {})
    queryClient.setQueryData(groupKeys.members("g1"), { requests: [], members: [] })
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useDeactivateGroup("g1"), { wrapper })

    await act(() => result.current.mutateAsync())

    expect(queryClient.getQueryState(groupKeys.detail("g1"))?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(groupKeys.members("g1"))?.isInvalidated).toBe(false)
  })
})

describe("handing the group over (QA-A331, QA-A344)", () => {
  const membersQuery = groupKeys.members("g1")
  const run = async (outcome: "ok" | "refused") => {
    vi.mocked(api.post).mockImplementation((() =>
      outcome === "ok"
        ? Promise.resolve({})
        : Promise.reject(new Error("Už není členem."))) as never)
    const queryClient = new QueryClient()
    queryClient.setQueryData(membersQuery, { members: [], requests: [] })
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useTransferAdmin("g1"), { wrapper })
    await act(() => result.current.mutateAsync("u2").catch(() => undefined))
    return queryClient.getQueryState(membersQuery)?.isInvalidated
  }

  it("handed over: the members aren't read again, the former admin may not", async () => {
    expect(await run("ok")).toBe(false)
  })

  it("refused (the member left meanwhile): the members are read again, so they aren't offered", async () => {
    expect(await run("refused")).toBe(true)
  })
})
