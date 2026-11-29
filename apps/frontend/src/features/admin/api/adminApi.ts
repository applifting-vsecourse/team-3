import { queryOptions } from "@tanstack/react-query"
import { z } from "zod"

import { api } from "@/lib/api-client"
import { reportReasonSchema, reportTargetTypeSchema } from "@/lib/reportReasons"

/** GET /api/admin/overview (PO 26. 11.): what the superadmin deactivated or blocked. */
export const adminOverviewSchema = z.object({
  hiddenEvents: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      startsAt: z.coerce.date(),
      reason: z.string().nullable(),
      hiddenAt: z.coerce.date().nullable(),
    }),
  ),
  blockedUsers: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      blockedAt: z.coerce.date(),
      reason: z.string().nullable(),
    }),
  ),
})
export type AdminOverview = z.infer<typeof adminOverviewSchema>

/**
 * GET /api/admin/reports (#542): open reports, oldest first, at most 100 of them, and how many are
 * open in all (`openCount`, review #545). `fraud` is the model's older reason the dialog doesn't
 * send; it reads as „Spam nebo podvod“.
 */
const adminReportSchema = z.object({
  id: z.string(),
  targetType: reportTargetTypeSchema,
  targetId: z.string(),
  targetLabel: z.string().nullable(),
  /** A user the superadmin blocked: the profile says „nenalezeno“, so the queue gives no link. */
  targetBlocked: z.boolean(),
  reason: z.union([reportReasonSchema, z.literal("fraud")]),
  note: z.string().nullable(),
  createdAt: z.coerce.date(),
  reporter: z.object({ id: z.string(), name: z.string() }),
})
export const adminReportsSchema = z.object({
  reports: z.array(adminReportSchema),
  openCount: z.number(),
})
export type AdminReport = z.infer<typeof adminReportSchema>

export const adminKeys = {
  all: () => ["admin"] as const,
  overview: (viewerId: string) => [...adminKeys.all(), "overview", viewerId] as const,
  reports: (viewerId: string) => [...adminKeys.all(), "reports", viewerId] as const,
}

export const adminOverviewQueryOptions = (viewerId: string) =>
  queryOptions({
    queryKey: adminKeys.overview(viewerId),
    queryFn: async () => adminOverviewSchema.parse(await api.get("admin/overview").json()),
  })

export const adminReportsQueryOptions = (viewerId: string) =>
  queryOptions({
    queryKey: adminKeys.reports(viewerId),
    queryFn: async () => adminReportsSchema.parse(await api.get("admin/reports").json()),
  })

/** The superadmin, as the session says it; the API decides again (AdminGuard). */
export const isSuperadmin = (user: { role?: string } | null | undefined): boolean =>
  user?.role === "admin"
