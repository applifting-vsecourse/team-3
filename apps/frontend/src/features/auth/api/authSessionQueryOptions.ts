import { queryOptions } from "@tanstack/react-query"

import { authKeys } from "@/lib/auth-keys"

import { authClient } from "@/features/auth/lib/auth-client"

export type SessionUser = {
  id: string
  email: string
  /** The full name, first name and surname (#346); others see `nickname`. */
  name: string
  nickname: string
  username: string
  role?: string
  /** B-011: without it the user can't join or create events and groups. */
  emailVerified: boolean
  /** Null until this account holder has confirmed being at least 18. */
  ageConfirmedAt?: string | null
  onboardingCompletedAt?: string | null
}

export const needsOnboarding = (user?: SessionUser | null) =>
  Boolean(user?.emailVerified && user.ageConfirmedAt && user.onboardingCompletedAt === null)

export type Session = {
  user: SessionUser
} | null

export const authSessionQueryOptions = () =>
  queryOptions({
    queryKey: authKeys.session(),
    queryFn: async (): Promise<Session> => {
      const { data, error } = await authClient.getSession()
      if (error) throw new Error(error.message ?? "Failed to load session")
      if (!data?.user) return null

      const user = data.user as typeof data.user & {
        username?: string | null
        nickname?: string | null
        role?: string | null
        ageConfirmedAt?: string | Date | null
        onboardingCompletedAt?: string | Date | null
      }

      return {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          nickname: user.nickname ?? user.name,
          username: user.username ?? "",
          role: user.role ?? undefined,
          emailVerified: Boolean(user.emailVerified),
          ageConfirmedAt: user.ageConfirmedAt ? String(user.ageConfirmedAt) : null,
          onboardingCompletedAt: user.onboardingCompletedAt
            ? String(user.onboardingCompletedAt)
            : user.onboardingCompletedAt,
        },
      }
    },
    staleTime: 30_000,
    // back in the window: maybe another tab signed someone else in meanwhile (QA-A294)
    refetchOnWindowFocus: "always",
  })
