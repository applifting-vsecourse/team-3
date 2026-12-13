import { useMutation, useQueryClient } from "@tanstack/react-query"

import { api } from "@/lib/api-client"
import { GROUPS_ROOT } from "@/lib/query-roots"

import { adminKeys } from "@/features/admin/api/adminApi"
import type { QueueTarget } from "@/features/admin/api/reportQueueApi"

export type ReportRef = Pick<QueueTarget, "targetType" | "targetId">

/**
 * POST /api/admin/reports/dismiss (#71): „Zamítnout nahlášení“ of one target, or „Zamítnout
 * vybrané“, with why when written (#596, review #698). Every admin list reads again: the queue, the counts,
 * the header's badge.
 */
export function useDismissReports() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ targets, note }: { targets: readonly ReportRef[]; note: string }) =>
      api
        .post("admin/reports/dismiss", {
          json: {
            targets: targets.map(({ targetType, targetId }) => ({ targetType, targetId })),
            // optional (Figma S-01zd): none written, none sent
            ...(note ? { note } : {}),
          },
        })
        .json<{ dismissed: number }>(),
    onSettled: () => queryClient.invalidateQueries({ queryKey: adminKeys.all() }),
  })
}

/** POST /api/admin/ratings/:kind/:id/delete with the required reason (#71): „Smazat hodnocení“. */
export function useDeleteRating(rating: { kind: "rating" | "participant_rating"; id: string }) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (reason: string) => {
      await api.post(`admin/ratings/${rating.kind}/${encodeURIComponent(rating.id)}/delete`, {
        json: { reason },
      })
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: adminKeys.all() }),
  })
}

/**
 * POST /api/admin/groups/:id/hide with the required reason (#71, decided 7. 12.): „Deaktivovat
 * skupinu“. The group's lists and page are read again too: it leaves all of them.
 */
export function useHideGroup(groupId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (reason: string) => {
      await api.post(`admin/groups/${encodeURIComponent(groupId)}/hide`, { json: { reason } })
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: adminKeys.all() })
      // groupKeys.all() of the groups feature, which this one may not import
      void queryClient.invalidateQueries({ queryKey: GROUPS_ROOT })
    },
  })
}
