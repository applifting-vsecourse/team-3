import { keepPreviousData, queryOptions } from "@tanstack/react-query"
import { z } from "zod"

import { api } from "@/lib/api-client"
import { reportReasonSchema, reportTargetTypeSchema } from "@/lib/reportReasons"

import { adminKeys } from "@/features/admin/api/adminApi"

/**
 * Nahlášení in Správa (#71, Figma S-01d): GET /api/admin/reports, the reported targets of a
 * status and type, each with all its reports; POST /api/admin/reports/dismiss.
 */

export const QUEUE_STATUSES = ["open", "resolved", "rejected"] as const
export const QUEUE_TYPES = ["all", "event", "group", "user", "rating"] as const
export const QUEUE_SORTS = ["oldest", "newest", "most"] as const
export type QueueStatus = (typeof QUEUE_STATUSES)[number]
export type QueueType = (typeof QUEUE_TYPES)[number]
export type QueueSort = (typeof QUEUE_SORTS)[number]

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

const reportedRatingSchema = ratingWordsSchema.extend({
  author: queuePersonSchema,
  participant: queuePersonSchema.nullable(),
  /** On the participant's public profile (a public event): the queue links there (#605). */
  isOnPublicProfile: z.boolean(),
  event: z.object({ id: z.string(), title: z.string() }),
})
export type ReportedRating = z.infer<typeof reportedRatingSchema>

/** `fraud` is the model's older reason the dialog doesn't send; it reads as „Spam nebo podvod“. */
const reasonSchema = z.union([reportReasonSchema, z.literal("fraud")])

const queueReportSchema = z.object({
  id: z.string(),
  reason: reasonSchema,
  note: z.string().nullable(),
  createdAt: z.coerce.date(),
  reporter: z.object({ id: z.string(), name: z.string() }),
  /** The rating as it was when reported (#67): its author may edit it for 14 days. */
  reported: ratingWordsSchema.nullable(),
})
export type QueueReport = z.infer<typeof queueReportSchema>

const contextSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("event"),
    startsAt: z.coerce.date(),
    locality: z.string(),
    approvedCount: z.number(),
    maxParticipants: z.number().nullable(),
    status: z.enum(["published", "cancelled", "hidden"]),
  }),
  z.object({ kind: z.literal("group"), members: z.number() }),
  z.object({ kind: z.literal("user"), since: z.coerce.date() }),
])
export type TargetContext = z.infer<typeof contextSchema>

const queueTargetSchema = z.object({
  targetType: reportTargetTypeSchema,
  targetId: z.string(),
  /** The event's title, the user's or group's name, a rating's event; null once it is gone. */
  targetLabel: z.string().nullable(),
  /** `blocked` user: no profile to open; `deactivated` event or group: still open to the superadmin. */
  targetState: z.enum(["active", "blocked", "deactivated"]),
  rating: reportedRatingSchema.nullable(),
  context: contextSchema.nullable(),
  /** Whom „Zablokovat …“ blocks; null once they are blocked or gone. */
  responsible: queuePersonSchema
    .extend({
      role: z.enum(["organizer", "admin", "author", "self"]),
      isAdmin: z.boolean(),
    })
    .nullable(),
  count: z.number(),
  reasons: z.array(z.object({ reason: reasonSchema, count: z.number() })),
  reports: z.array(queueReportSchema),
  oldestAt: z.coerce.date(),
  closed: z
    .object({
      at: z.coerce.date(),
      by: z.object({ id: z.string(), name: z.string() }).nullable(),
      /** Why (#596): the dismissal's reason or the intervention's; null for older ones. */
      note: z.string().nullable(),
    })
    .nullable(),
  /** Open reports of the responsible person's other things. */
  otherOpen: z.number(),
  earlier: z
    .object({
      type: z.string(),
      at: z.coerce.date(),
      revertedAt: z.coerce.date().nullable(),
      isOnPerson: z.boolean(),
    })
    .nullable(),
})
export type QueueTarget = z.infer<typeof queueTargetSchema>

const reportQueueSchema = z.object({
  targets: z.array(queueTargetSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  counts: z.record(z.enum(QUEUE_STATUSES), z.number()),
  open: z.object({
    reports: z.number(),
    targets: z.number(),
    oldestAt: z.coerce.date().nullable(),
  }),
})
export type ReportQueue = z.infer<typeof reportQueueSchema>

export type QueueParams = { status: QueueStatus; type: QueueType; sort: QueueSort; page: number }

export const reportQueueKeys = {
  list: (viewerId: string, params: QueueParams) =>
    [...adminKeys.all(), "report-queue", viewerId, params] as const,
}

// keepPreviousData: a chip or a page keeps the rows on screen until the next ones come
export const reportQueueQueryOptions = (viewerId: string, params: QueueParams) =>
  queryOptions({
    queryKey: reportQueueKeys.list(viewerId, params),
    queryFn: async () =>
      reportQueueSchema.parse(await api.get("admin/reports", { searchParams: params }).json()),
    placeholderData: keepPreviousData,
  })
