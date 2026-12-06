import type { ReactNode } from "react"
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query"
import { act, renderHook } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { BROWSER_INVITE_KEY } from "@/lib/browserInvite"

import { authClient } from "@/features/auth/lib/auth-client"

import { useSignIn } from "./useSignIn"
import { useSignOut } from "./useSignOut"

vi.mock("@/features/auth/lib/auth-client", () => ({
  authClient: {
    signIn: { email: vi.fn() },
    signOut: vi.fn(),
    getSession: vi.fn(),
  },
}))
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }))

const wrapperWith = (queryClient: QueryClient) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }

/** useSignIn with the session watched, as the header does: what it reads after signing in. */
const signInAs = (onboardingCompletedAt: string | null) => {
  const queryClient = new QueryClient()
  queryClient.setQueryData(["auth", "session"], null)
  return renderHook(
    () => {
      // the session's own key: the answer is the test's, not part of it
      // eslint-disable-next-line @tanstack/query/exhaustive-deps
      useQuery({
        queryKey: ["auth", "session"],
        queryFn: () => ({ user: { id: "u1", onboardingCompletedAt } }),
        staleTime: Infinity,
      })
      return useSignIn()
    },
    { wrapper: wrapperWith(queryClient) },
  )
}

beforeEach(() => {
  localStorage.setItem(BROWSER_INVITE_KEY, JSON.stringify({ code: "x", savedAt: Date.now() }))
  vi.mocked(authClient.signIn.email).mockResolvedValue({ data: {}, error: null })
  vi.mocked(authClient.signOut).mockResolvedValue({ data: {}, error: null })
})

describe("the invite remembered in this browser (QA-A214)", () => {
  it("is forgotten on signing out: the next person on the computer doesn't get it", async () => {
    const queryClient = new QueryClient()
    const { result } = renderHook(() => useSignOut(), { wrapper: wrapperWith(queryClient) })

    await act(() => result.current.mutateAsync())

    expect(localStorage.getItem(BROWSER_INVITE_KEY)).toBeNull()
  })

  it("is forgotten on signing into an account past its onboarding", async () => {
    const { result } = signInAs("2026-11-01T10:00:00.000Z")

    await act(() => result.current.mutateAsync({ email: "a@b.cz", password: "x" }))

    expect(localStorage.getItem(BROWSER_INVITE_KEY)).toBeNull()
  })

  it("stays for a new account that still has its onboarding ahead, which answers it", async () => {
    const { result } = signInAs(null)

    await act(() => result.current.mutateAsync({ email: "a@b.cz", password: "x" }))

    expect(localStorage.getItem(BROWSER_INVITE_KEY)).not.toBeNull()
  })

  it("signing in with the password stays signed in, as with Google (QA-A144)", async () => {
    const { result } = signInAs("2026-11-01T10:00:00.000Z")

    await act(() => result.current.mutateAsync({ email: "a@b.cz", password: "x" }))

    expect(authClient.signIn.email).toHaveBeenCalledWith({
      email: "a@b.cz",
      password: "x",
      rememberMe: true,
    })
  })
})
