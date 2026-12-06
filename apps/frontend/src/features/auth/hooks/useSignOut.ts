import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"

import { authKeys } from "@/lib/auth-keys"
import { forgetBrowserInvite } from "@/lib/browserInvite"
import { dropViewerScopedLists } from "@/lib/dropViewerScopedLists"

import { authClient } from "@/features/auth/lib/auth-client"

export function useSignOut() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  return useMutation({
    mutationFn: () => authClient.signOut().then(() => undefined),
    onSuccess: async () => {
      dropViewerScopedLists(queryClient)
      // a code a visitor opened here isn't the next person's (QA-A214)
      forgetBrowserInvite()
      await queryClient.invalidateQueries({ queryKey: authKeys.session() })
      await navigate({ to: "/login" })
    },
  })
}
