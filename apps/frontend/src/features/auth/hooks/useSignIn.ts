import { useMutation, useQueryClient } from "@tanstack/react-query"

import { authKeys } from "@/lib/auth-keys"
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
    mutationFn: async ({ email, password, rememberMe = false }: SignInInput) => {
      const { error } = await authClient.signIn.email({ email, password, rememberMe })
      if (error) throw toAuthRequestError(error, "Přihlášení se nepovedlo. Zkus to prosím znovu.")
    },
    onSuccess: async () => {
      dropViewerScopedLists(queryClient)
      await queryClient.invalidateQueries({ queryKey: authKeys.session() })
      announceViewerChange()
    },
  })
}
