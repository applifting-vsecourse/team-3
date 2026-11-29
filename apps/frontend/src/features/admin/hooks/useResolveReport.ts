import { useMutation, useQueryClient } from "@tanstack/react-query"

import { api } from "@/lib/api-client"

import { adminKeys } from "@/features/admin/api/adminApi"

/** POST /api/admin/reports/:id/resolve (#542): „Vyřešeno“; the queue reads again. */
export function useResolveReport() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (reportId: string) => {
      await api.post(`admin/reports/${encodeURIComponent(reportId)}/resolve`)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: adminKeys.all() }),
  })
}
