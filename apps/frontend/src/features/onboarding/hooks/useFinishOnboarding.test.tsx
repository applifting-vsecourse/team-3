import type { ReactNode } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { useFinishOnboarding } from "./useFinishOnboarding"

const { post } = vi.hoisted(() => ({ post: vi.fn() }))
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  api: { post },
}))

const RESULT = {
  onboardingCompletedAt: "2026-12-28T10:00:00Z",
  localitySlug: "praha",
  hasInterests: true,
}
const PREFERENCES = { homeLocalityId: "praha", interestIds: ["beh"] }

const show = () => {
  const onFinish = vi.fn(() => Promise.resolve())
  const client = new QueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  return { onFinish, hook: renderHook(() => useFinishOnboarding(onFinish), { wrapper }).result }
}

describe("useFinishOnboarding", () => {
  beforeEach(() => {
    post.mockReset().mockReturnValue({ json: () => Promise.resolve(RESULT) })
  })

  it("a double click saves once and goes where the first click led", async () => {
    const { hook, onFinish } = show()
    act(() => {
      hook.current.submit(PREFERENCES, "partners")
      hook.current.submit(PREFERENCES)
    })
    await waitFor(() => expect(onFinish).toHaveBeenCalledWith(RESULT, true, "partners"))
    expect(post).toHaveBeenCalledTimes(1)
    expect(post).toHaveBeenCalledWith("me/profile/onboarding", { json: PREFERENCES })
  })

  it("leaving saves no preferences", async () => {
    const { hook, onFinish } = show()
    act(() => hook.current.submit(null))
    await waitFor(() => expect(onFinish).toHaveBeenCalledWith(RESULT, false, "events"))
    expect(post).toHaveBeenCalledWith("me/profile/onboarding/skip", expect.anything())
  })

  it("an incomplete choice sends nothing", () => {
    const { hook } = show()
    act(() => hook.current.submit(undefined))
    expect(post).not.toHaveBeenCalled()
  })

  it("after a failure it says so and can be sent again", async () => {
    const { hook, onFinish } = show()
    post.mockReturnValueOnce({ json: () => Promise.reject(new Error("Internal server error")) })
    act(() => hook.current.submit(PREFERENCES))
    await waitFor(() =>
      expect(hook.current.errorMessage).toBe("Nastavení se nepodařilo uložit. Zkus to znovu."),
    )
    act(() => hook.current.submit(PREFERENCES))
    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1))
  })
})
