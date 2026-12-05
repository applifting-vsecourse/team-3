import { useMutation, useQueryClient } from "@tanstack/react-query"

import { api } from "@/lib/api-client"

import { adminKeys } from "@/features/admin/api/adminApi"
import type { ReportOutcome } from "@/features/admin/components/ResolveReportDialog"

/**
 * POST /api/admin/reports/:id/resolve (#542, #596): how it ended and why; the queue reads again.
 */
export function useResolveReport() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      reportId,
      outcome,
      note,
    }: {
      reportId: string
      outcome: ReportOutcome
      note: string
    }) => {
      await api.post(`admin/reports/${encodeURIComponent(reportId)}/resolve`, {
        json: { outcome, note },
      })
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: adminKeys.all() }),
  })
}
