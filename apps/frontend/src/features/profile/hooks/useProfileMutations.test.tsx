import type { ReactNode } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { api } from "@/lib/api-client"
import type * as ApiClient from "@/lib/api-client"
import { authKeys } from "@/lib/auth-keys"

import { useSaveProfile } from "./useProfileMutations"

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClient>()),
  api: { patch: vi.fn() },
}))

const saved = {
  id: "me",
  name: "Jana Nováková",
  firstName: "Jana",
  lastName: "Nováková",
  nickname: "Janča",
  email: "jana@example.com",
  emailVerified: true,
  hasPassword: true,
  bio: null,
  photoKey: null,
  visibility: { photo: "everyone", bio: "everyone", pastEvents: "friends" },
  homeLocality: null,
  interests: [],
  partnerDiscoverable: true,
}

const setup = (sessionUserId: string) => {
  const queryClient = new QueryClient()
  queryClient.setQueryData(authKeys.session(), {
    user: { id: sessionUserId, email: "x", name: "Jana Malá", nickname: "Jana", username: "" },
  })
  vi.mocked(api.patch).mockReturnValue({
    json: () => Promise.resolve(saved),
  } as unknown as ReturnType<typeof api.patch>)
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  const { result } = renderHook(() => useSaveProfile("me"), { wrapper })
  return { queryClient, result }
}

const input = { nickname: "Janča", homeLocalityId: null, interestIds: [] }

describe("useSaveProfile and the session (#346)", () => {
  it("puts the saved name and nickname into the session, so the header shows them at once", async () => {
    const { queryClient, result } = setup("me")

    await result.current.mutateAsync(input)

    await waitFor(() =>
      expect(queryClient.getQueryData(authKeys.session())).toMatchObject({
        user: { id: "me", name: "Jana Nováková", nickname: "Janča" },
      }),
    )
  })

  it("leaves someone else's session alone", async () => {
    const { queryClient, result } = setup("someone-else")

    await result.current.mutateAsync(input)

    expect(queryClient.getQueryData(authKeys.session())).toMatchObject({
      user: { id: "someone-else", name: "Jana Malá", nickname: "Jana" },
    })
  })
})
