import { useMutation } from "@tanstack/react-query"
import { z } from "zod"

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

/** `hasOpenReport`: this person's report of it is open still, nothing new was written (#67). */
const reportResultSchema = z.object({ hasOpenReport: z.boolean() })
export type ReportResult = z.infer<typeof reportResultSchema>

/**
 * POST /api/reports (#542). A second report of the same target while the first is open writes
 * nothing and says so (#67): the dialog tells the reporter the superadmin is on it.
 */
export function useReport() {
  return useMutation({
    mutationFn: async (report: NewReport): Promise<ReportResult> =>
      reportResultSchema.parse(await api.post("reports", { json: report }).json()),
  })
}
