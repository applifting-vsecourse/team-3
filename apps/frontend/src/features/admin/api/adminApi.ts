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

/** Someone the queue names (#67); `isGone`: blocked or deleted, the profile is „nenalezeno“. */
const queuePersonSchema = z.object({ id: z.string(), name: z.string(), isGone: z.boolean() })
export type QueuePerson = z.infer<typeof queuePersonSchema>

/** A rating's stars and comment: as reported (#67), or as they are now. */
const ratingWordsSchema = z.object({
  stars: z.number(),
  organizerStars: z.number().nullable(),
  comment: z.string().nullable(),
})
export type RatingWords = z.infer<typeof ratingWordsSchema>

/**
 * GET /api/admin/reports (#542, #67): open reports, oldest first, at most 100 of them, and how
 * many are open in all (`openCount`, review #545). `fraud` is the model's older reason the dialog
 * doesn't send; it reads as „Spam nebo podvod“.
 */
const adminReportSchema = z.object({
  id: z.string(),
  targetType: reportTargetTypeSchema,
  targetId: z.string(),
  /** The event's title, the user's or group's name, a rating's event; null once it is gone. */
  targetLabel: z.string().nullable(),
  /**
   * `blocked` user: the profile says „nenalezeno“, so the queue gives no link. `deactivated`
   * event or group: the superadmin still opens it and can put it back.
   */
  targetState: z.enum(["active", "blocked", "deactivated"]),
  /** A reported rating (#67): its current text, who wrote it, about whom and at which event. */
  rating: ratingWordsSchema
    .extend({
      author: queuePersonSchema,
      participant: queuePersonSchema.nullable(),
      /** On the participant's public profile (a public event): the queue links there (#605). */
      isOnPublicProfile: z.boolean(),
      event: z.object({ id: z.string(), title: z.string() }),
    })
    .nullable(),
  /**
   * The rating as it was when reported (#67): its author may edit it for 14 days. Null for other
   * targets, older reports and once the author deleted their account.
   */
  reported: ratingWordsSchema.nullable(),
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
