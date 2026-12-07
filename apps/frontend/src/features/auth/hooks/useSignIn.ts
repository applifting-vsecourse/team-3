import { useMutation, useQueryClient } from "@tanstack/react-query"

import { authKeys } from "@/lib/auth-keys"
import { forgetBrowserInvite } from "@/lib/browserInvite"
import { dropViewerScopedLists } from "@/lib/dropViewerScopedLists"
import { announceViewerChange } from "@/lib/viewerChange"

import { authClient } from "@/features/auth/lib/auth-client"
import { toAuthRequestError } from "@/features/auth/lib/auth-errors"

type SignInInput = {
  email: string
  password: string
  rememberMe?: boolean
}

export function useSignIn() {
  const queryClient = useQueryClient()

  return useMutation({
    // stays signed in like an account from Google or the verification link: closing the browser
    // doesn't sign out one way of signing in but not the other (QA-A144)
    mutationFn: async ({ email, password, rememberMe = true }: SignInInput) => {
      const { error } = await authClient.signIn.email({ email, password, rememberMe })
      if (error) throw toAuthRequestError(error, "Přihlášení se nepovedlo. Zkus to prosím znovu.")
    },
    onSuccess: async () => {
      dropViewerScopedLists(queryClient)
      await queryClient.invalidateQueries({ queryKey: authKeys.session() })
      announceViewerChange()
      // an account past its onboarding never answers the invite: it isn't theirs to keep (QA-A214)
      const session = queryClient.getQueryData<{
        user?: { onboardingCompletedAt?: unknown }
      } | null>(authKeys.session())
      if (session?.user?.onboardingCompletedAt) forgetBrowserInvite()
    },
  })
}
