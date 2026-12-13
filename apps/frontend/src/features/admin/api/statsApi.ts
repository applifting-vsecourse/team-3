import { queryOptions } from "@tanstack/react-query"
import { z } from "zod"

import { api } from "@/lib/api-client"

import { adminKeys } from "@/features/admin/api/adminApi"
import { historyItemSchema } from "@/features/admin/api/historyApi"

const countedSchema = z.object({ name: z.string(), count: z.number().int() })

const statsSchema = z.object({
  openReports: z.object({
    count: z.number().int(),
    targets: z.number().int(),
    oldestAt: z.coerce.date().nullable(),
  }),
  eventsThisWeek: z.object({ count: z.number().int(), lastWeek: z.number().int() }),
  newEvents: z.object({
    count: z.number().int(),
    organizers: z.number().int(),
    groups: z.number().int(),
  }),
  newUsers: z.object({
    count: z.number().int(),
    total: z.number().int(),
    blocked: z.number().int(),
  }),
  resolution: z.object({
    averageHours: z.number().nullable(),
    total: z.number().int(),
    withinGoal: z.number().int(),
  }),
  weekly: z.array(z.object({ weekStart: z.coerce.date(), count: z.number().int() })),
  activities: z.array(countedSchema),
  places: z.array(countedSchema),
  decisions: z.object({
    total: z.number().int(),
    deactivations: z.number().int(),
    blocks: z.number().int(),
    dismissals: z.number().int(),
    deletedRatings: z.number().int(),
    reverted: z.number().int(),
  }),
  lastAction: historyItemSchema.nullable(),
})
export type AdminStats = z.infer<typeof statsSchema>

/** GET /api/admin/stats (#353, Figma S-03): the whole tab in one answer. */
export const adminStatsQueryOptions = (viewerId: string) =>
  queryOptions({
    queryKey: [...adminKeys.all(), "stats", viewerId] as const,
    queryFn: async () => statsSchema.parse(await api.get("admin/stats").json()),
  })
