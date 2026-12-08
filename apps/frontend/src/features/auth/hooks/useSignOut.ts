import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"

import { authKeys } from "@/lib/auth-keys"
import { forgetBrowserInvite } from "@/lib/browserInvite"
import { dropViewerScopedLists } from "@/lib/dropViewerScopedLists"
import { announceViewerChange } from "@/lib/viewerChange"

import { authClient } from "@/features/auth/lib/auth-client"
import { toAuthRequestError } from "@/features/auth/lib/auth-errors"

export function useSignOut() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  return useMutation({
    // BetterAuth answers a failure with `error`, it doesn't throw: a refused sign-out must not
    // look like one that went through, the person stays signed in (QA-A148)
    mutationFn: async () => {
      const { error } = await authClient.signOut()
      if (error) throw toAuthRequestError(error, "Odhlášení se nepovedlo. Zkus to prosím znovu.")
    },
    onSuccess: async () => {
      dropViewerScopedLists(queryClient)
      // a code a visitor opened here isn't the next person's (QA-A214)
      forgetBrowserInvite()
      await queryClient.invalidateQueries({ queryKey: authKeys.session() })
      announceViewerChange()
      // Signing out is a deliberate way out, and the session is gone by now: asking
      // „Odejít bez uložení?“ (#332) here would offer a „Zůstat“ that can't save anything.
      await navigate({ to: "/login", ignoreBlocker: true })
    },
  })
}
