import { QueryClient } from "@tanstack/react-query"
import { afterEach, describe, expect, it, vi } from "vitest"

import type * as ApiClient from "@/lib/api-client"
import { api } from "@/lib/api-client"
import { authKeys } from "@/lib/auth-keys"
import { Route } from "@/routes/pozvanka.$code"

import type { Session } from "@/features/auth/api/authSessionQueryOptions"
import { inviteKeys } from "@/features/invites/api/invitesQueryOptions"
import { pendingInvite } from "@/features/invites/lib/invite"

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClient>()),
  api: { get: vi.fn() },
}))

const CODE = "q3Zr1hXkE0bLw9yT2vNcAa"
const user = (changes: Partial<NonNullable<Session>["user"]> = {}): Session => ({
  user: {
    id: "me",
    email: "me@example.test",
    name: "Já",
    nickname: "Já",
    username: "",
    emailVerified: true,
    ageConfirmedAt: "2026-11-01",
    onboardingCompletedAt: "2026-11-01",
    ...changes,
  },
})

/** Where the invite link sends one, as the redirect `beforeLoad` throws. */
type InviterData = { id: string; name: string; interests: string[]; upcomingEventsCount: number }
const tomas: InviterData = { id: "u1", name: "Tomáš", interests: [], upcomingEventsCount: 2 }

const leadsTo = async (code: string, session: Session, inviter?: InviterData | null) => {
  const queryClient = new QueryClient()
  queryClient.setQueryData(authKeys.session(), session)
  if (inviter !== undefined) queryClient.setQueryData(inviteKeys.inviter(code), inviter)
  const beforeLoad = Route.options.beforeLoad as unknown as (args: unknown) => Promise<void>
  try {
    await beforeLoad({
      context: { queryClient },
      params: { code },
      location: { state: { emailVerification: { error: "TOKEN_EXPIRED" } } },
    })
  } catch (thrown) {
    return (thrown as { options: Record<string, unknown> }).options
  }
  // no redirect: the page itself, „Pozvánka už neplatí“
  return "stays"
}

describe("the invite link /pozvanka/:code (#406, #554)", () => {
  afterEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
  })

  it("signed out: remembers the code and lands on the inviter's profile with it (#554)", async () => {
    await expect(leadsTo(CODE, null, tomas)).resolves.toMatchObject({
      to: "/uzivatele/$userId",
      params: { userId: "u1" },
      search: { pozvanka: CODE },
      // an expired verification link's dialog goes along (#155)
      state: { emailVerification: { error: "TOKEN_EXPIRED" } },
      replace: true,
    })
    expect(pendingInvite(undefined)).toBe(CODE)
  })

  it("signed out, the lookup failed (offline): on to the sign-up with the code, as before", async () => {
    vi.mocked(api.get).mockReturnValue({
      json: () => Promise.reject(new Error("offline")),
    } as never)
    await expect(leadsTo(CODE, null)).resolves.toMatchObject({
      to: "/signup",
      search: { from: `/pozvanka/${CODE}` },
      state: { emailVerification: { error: "TOKEN_EXPIRED" } },
    })
    expect(pendingInvite(undefined)).toBe(CODE)
  })

  it.each([
    ["a malformed code", "nope", undefined],
    ["a replaced code, a blocked or deleted inviter (404)", CODE, null],
  ] as const)(
    "signed out with %s: stays on „Pozvánka už neplatí“, nothing remembered",
    async (_, code, inviter) => {
      await expect(leadsTo(code, null, inviter)).resolves.toBe("stays")
      expect(pendingInvite(undefined)).toBeNull()
    },
  )

  it("a new account in the onboarding: the onboarding, the link in `from`", async () => {
    await expect(leadsTo(CODE, user({ onboardingCompletedAt: null }))).resolves.toMatchObject({
      to: "/vitej",
      search: { from: `/pozvanka/${CODE}` },
    })
  })

  it("signed in: the inviter's profile with the ordinary „Přidat do přátel“, no wall", async () => {
    const to = await leadsTo(CODE, user(), tomas)
    expect(to).toMatchObject({ to: "/uzivatele/$userId", params: { userId: "u1" } })
    // no `?pozvanka=`: the wall is for visitors only
    expect((to as Record<string, unknown>).search).toBeUndefined()
  })

  it("signed in: the code is not remembered (a shared computer)", async () => {
    await leadsTo(CODE, user(), tomas)
    await leadsTo(CODE, user({ onboardingCompletedAt: null }))
    expect(pendingInvite(undefined)).toBeNull()
  })

  it("one's own link: Můj profil", async () => {
    await expect(leadsTo(CODE, user(), { ...tomas, id: "me", name: "Já" })).resolves.toMatchObject({
      to: "/profil",
    })
  })

  it("an invalid code signed in: „Pozvánka už neplatí“ too", async () => {
    await expect(leadsTo(CODE, user(), null)).resolves.toBe("stays")
  })

  it("signed in, the lookup failed: stays on the link to try again (QA-A217)", async () => {
    vi.mocked(api.get).mockReturnValue({
      json: () => Promise.reject(new Error("offline")),
    } as never)
    await expect(leadsTo(CODE, user())).resolves.toBe("stays")
  })
})
