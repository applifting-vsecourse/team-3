import { useMutation } from "@tanstack/react-query"

import { api } from "@/lib/api-client"
import type { ReportReason, ReportTargetType } from "@/lib/reportReasons"

/** The same limit as the API's CreateReportDto (#542). */
export const REPORT_NOTE_MAX_LENGTH = 500

export type NewReport = {
  targetType: ReportTargetType
  targetId: string
  reason: ReportReason
  note: string | null
}

/**
 * POST /api/reports (#542). 204 also for a second report of the same target while the first is
 * open: the reporter hears the same thanks, nothing piles up.
 */
export function useReport() {
  return useMutation({
    mutationFn: async (report: NewReport) => {
      await api.post("reports", { json: report })
    },
  })
}
