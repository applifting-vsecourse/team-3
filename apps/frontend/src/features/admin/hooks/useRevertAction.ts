import { useMutation, useQueryClient } from "@tanstack/react-query"

import { api } from "@/lib/api-client"

import { adminKeys } from "@/features/admin/api/adminApi"

/**
 * POST /api/admin/actions/:id/revert (#71, B-063): „Vrátit“ in the history. Every admin list
 * reads again: the user is unblocked, the event public, the rating back.
 */
export function useRevertAction() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (actionId: string) => {
      await api.post(`admin/actions/${encodeURIComponent(actionId)}/revert`)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: adminKeys.all() }),
  })
}
