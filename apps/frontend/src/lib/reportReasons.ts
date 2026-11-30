import { z } from "zod"

/**
 * „Nahlásit“ (#542): what can be reported and why, shared by the dialog (features/reports) and
 * the superadmin's queue (features/admin), which read the reasons the same way.
 */
export const reportTargetTypeSchema = z.enum(["event", "user"])
export type ReportTargetType = z.infer<typeof reportTargetTypeSchema>

export const reportReasonSchema = z.enum(["spam", "inappropriate", "dangerous", "other"])
export type ReportReason = z.infer<typeof reportReasonSchema>

/** The dialog's reasons in its order. */
export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  spam: "Spam nebo podvod",
  inappropriate: "Nevhodný obsah",
  dangerous: "Nebezpečné chování",
  other: "Něco jiného",
}
