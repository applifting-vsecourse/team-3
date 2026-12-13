import { queryOptions } from "@tanstack/react-query"
import { z } from "zod"

import { api } from "@/lib/api-client"

import { adminKeys } from "@/features/admin/api/adminApi"
import type { BlockPreview } from "@/features/admin/lib/blockUser"

const blockPreviewSchema = z.object({
  name: z.string(),
  upcomingEvents: z.number().int(),
  signedUp: z.number().int(),
  groups: z.array(z.object({ id: z.string(), name: z.string(), members: z.number().int() })),
  openReports: z.number().int(),
}) satisfies z.ZodType<BlockPreview>

/** GET /api/admin/users/:id/block-preview: „Co se stane“ in the block dialog (#71). */
export const blockPreviewQueryOptions = (userId: string) =>
  queryOptions({
    queryKey: [...adminKeys.all(), "block-preview", userId] as const,
    queryFn: async () =>
      blockPreviewSchema.parse(
        await api.get(`admin/users/${encodeURIComponent(userId)}/block-preview`).json(),
      ),
  })
