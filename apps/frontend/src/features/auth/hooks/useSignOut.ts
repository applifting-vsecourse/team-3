import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"

import { authKeys } from "@/lib/auth-keys"
import { dropViewerScopedLists } from "@/lib/dropViewerScopedLists"
import { announceViewerChange } from "@/lib/viewerChange"

import { authClient } from "@/features/auth/lib/auth-client"

export function useSignOut() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  return useMutation({
    mutationFn: () => authClient.signOut().then(() => undefined),
    onSuccess: async () => {
      dropViewerScopedLists(queryClient)
      await queryClient.invalidateQueries({ queryKey: authKeys.session() })
      announceViewerChange()
      // Signing out is a deliberate way out, and the session is gone by now: asking
      // „Odejít bez uložení?“ (#332) here would offer a „Zůstat“ that can't save anything.
      await navigate({ to: "/login", ignoreBlocker: true })
    },
  })
}
