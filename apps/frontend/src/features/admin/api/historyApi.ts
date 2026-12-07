import { keepPreviousData, queryOptions } from "@tanstack/react-query"
import { z } from "zod"

import { api } from "@/lib/api-client"

import { adminKeys } from "@/features/admin/api/adminApi"

/** GET /api/admin/actions (#71): the chips, the period, the search and the page. */
export type HistoryParams = {
  filter: "all" | "event" | "group" | "user" | "rating" | "dismissed" | "reverted"
  period: "all" | "7d" | "30d" | "90d"
  q: string
  page: number
}

const personSchema = z.object({ id: z.string(), name: z.string() })

export const historyItemSchema = z.object({
  id: z.string(),
  type: z.string(),
  targetType: z.string(),
  targetId: z.string(),
  target: z.object({ label: z.string().nullable(), eventId: z.string().nullable() }),
  reason: z.string(),
  reasonKind: z.string().nullable(),
  reportCount: z.number().int(),
  at: z.coerce.date(),
  by: personSchema,
  revertedAt: z.coerce.date().nullable(),
  revertedBy: personSchema.nullable(),
  canRevert: z.boolean(),
})
export type HistoryItem = z.infer<typeof historyItemSchema>

const historyPageSchema = z.object({
  items: z.array(historyItemSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
})
export type HistoryPage = z.infer<typeof historyPageSchema>

const searchParams = ({ filter, period, q }: Omit<HistoryParams, "page">) => ({
  filter,
  period,
  ...(q ? { q } : {}),
})

// keepPreviousData: a chip or a page keeps the rows on screen until the next ones come
export const historyQueryOptions = (viewerId: string, params: HistoryParams) =>
  queryOptions({
    queryKey: [...adminKeys.all(), "history", viewerId, params] as const,
    queryFn: async () =>
      historyPageSchema.parse(
        await api
          .get("admin/actions", { searchParams: { ...searchParams(params), page: params.page } })
          .json(),
      ),
    placeholderData: keepPreviousData,
  })

/** „Export CSV“: the file the API makes, with the same filters, saved by the browser. */
export async function downloadHistoryCsv(params: Omit<HistoryParams, "page">): Promise<void> {
  const blob = await api.get("admin/actions/export", { searchParams: searchParams(params) }).blob()
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = "historie-zasahu.csv"
  link.click()
  // revoked at once, Firefox may cancel the download it has just started
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
