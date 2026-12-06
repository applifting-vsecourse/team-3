import { useMutation, useQueryClient } from "@tanstack/react-query"

import { api } from "@/lib/api-client"

import { adminKeys } from "@/features/admin/api/adminApi"
import type { ReportRef } from "@/features/admin/hooks/useReportDecisions"

const adminUserPath = (userId: string, action: "block" | "unblock") =>
  `admin/users/${encodeURIComponent(userId)}/${action}`

/**
 * POST /api/admin/users/:id/block with the required reason (PO 26. 11.). `onChanged` lets the
 * page read again what depends on it (the profile is gone for others once blocked). `report`:
 * the reported event, group or rating the block comes from („Zablokovat organizátora“, #71),
 * whose reports it resolves too.
 */
export function useBlockUser(
  userId: string,
  onChanged?: () => Promise<unknown>,
  report?: ReportRef,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (reason: string) => {
      await api.post(adminUserPath(userId, "block"), {
        json: report
          ? { reason, report: { targetType: report.targetType, targetId: report.targetId } }
          : { reason },
      })
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: adminKeys.all() })
      await onChanged?.()
    },
  })
}

/** POST /api/admin/users/:id/unblock. */
export function useUnblockUser() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (userId: string) => {
      await api.post(adminUserPath(userId, "unblock"))
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: adminKeys.all() }),
  })
}
