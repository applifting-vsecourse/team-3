import { useMutation, useQueryClient } from "@tanstack/react-query"

import { api } from "@/lib/api-client"

import { adminKeys } from "@/features/admin/api/adminApi"
import type { BlockRequest } from "@/features/admin/lib/blockUser"

const adminUserPath = (userId: string, action: "block" | "unblock") =>
  `admin/users/${encodeURIComponent(userId)}/${action}`

/**
 * POST /api/admin/users/:id/block with the reason, its kind and what happens to the upcoming
 * events (#71). `onChanged` lets the page read again what depends on it (the profile is gone for
 * others once blocked). The block resolves the open reports of the profile and of the upcoming
 * events it cancels or deactivates.
 */
export function useBlockUser(userId: string, onChanged?: () => Promise<unknown>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (request: BlockRequest) => {
      await api.post(adminUserPath(userId, "block"), { json: request })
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
