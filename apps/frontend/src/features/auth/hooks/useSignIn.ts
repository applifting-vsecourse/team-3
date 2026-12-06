import { useMutation, useQueryClient } from "@tanstack/react-query"

import { authKeys } from "@/lib/auth-keys"
import { forgetBrowserInvite } from "@/lib/browserInvite"
import { dropViewerScopedLists } from "@/lib/dropViewerScopedLists"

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
    mutationFn: async ({ email, password, rememberMe = false }: SignInInput) => {
      const { error } = await authClient.signIn.email({ email, password, rememberMe })
      if (error) throw toAuthRequestError(error, "Přihlášení se nepovedlo. Zkus to prosím znovu.")
    },
    onSuccess: async () => {
      dropViewerScopedLists(queryClient)
      await queryClient.invalidateQueries({ queryKey: authKeys.session() })
      // an account past its onboarding never answers the invite: it isn't theirs to keep (QA-A214)
      const session = queryClient.getQueryData<{
        user?: { onboardingCompletedAt?: unknown }
      } | null>(authKeys.session())
      if (session?.user?.onboardingCompletedAt) forgetBrowserInvite()
    },
  })
}
