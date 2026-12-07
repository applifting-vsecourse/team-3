import type { ReactNode } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { groupKeys } from "@/features/groups/api/groupsQueryOptions"

import { useFreshRequestCount } from "./useFreshRequestCount"

const { get } = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock("@/lib/api-client", () => ({ api: { get } }))

const members = (requests: number) => ({
  members: [],
  requests: Array.from({ length: requests }, (_, i) => ({
    userId: `u${i}`,
    nickname: `Uživatel ${i}.`,
    fullName: null,
    role: "member",
    since: "2026-12-01T10:00:00.000Z",
    message: null,
    joinedVia: null,
  })),
})

const setup = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  const { result } = renderHook(() => useFreshRequestCount("g1"), { wrapper })
  return { queryClient, count: result.current }
}

beforeEach(() => get.mockReset())

describe("useFreshRequestCount (QA-A318)", () => {
  it("asks the server at the save, not what the page loaded earlier", async () => {
    const { queryClient, count } = setup()
    queryClient.setQueryData(groupKeys.members("g1"), members(0))
    get.mockReturnValue({ json: () => Promise.resolve(members(2)) })

    await expect(count()).resolves.toBe(2)
    expect(get).toHaveBeenCalledWith("groups/g1/members")
  })

  it("is null when the list can't be loaded, so the dialog asks anyway", async () => {
    const { count } = setup()
    get.mockReturnValue({ json: () => Promise.reject(new Error("500")) })

    await expect(count()).resolves.toBeNull()
  })
})
