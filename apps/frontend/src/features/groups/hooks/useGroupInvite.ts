import { useMutation, useQueryClient } from "@tanstack/react-query"

import { api } from "@/lib/api-client"

import { groupInviteKeys } from "@/features/groups/api/groupInviteQueryOptions"
import {
  acceptGroupInviteSchema,
  groupInviteSchema,
} from "@/features/groups/api/groupInviteSchemas"
import { groupKeys } from "@/features/groups/api/groupsQueryOptions"

const invitePath = (groupId: string) => `groups/${encodeURIComponent(groupId)}/invite`

/** „Vytvořit odkaz“ / „Vytvořit nový odkaz“ (#352): valid 14 days, the old one stops at once. */
export function useCreateGroupInvite(groupId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => groupInviteSchema.parse(await api.post(invitePath(groupId)).json()),
    onSuccess: (invite) => queryClient.setQueryData(groupInviteKeys.admin(groupId), invite),
  })
}

/** „Zneplatnit odkaz“ (#352): nobody joins through it any more. */
export function useRevokeGroupInvite(groupId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      await api.delete(invitePath(groupId))
    },
    onSuccess: () => queryClient.setQueryData(groupInviteKeys.admin(groupId), null),
  })
}

/** „Poslat e-mailem“ (#352): the current link to an address, also of someone without an account. */
export function useSendGroupInviteEmail(groupId: string) {
  return useMutation({
    mutationFn: async (email: string) => {
      await api.post(`${invitePath(groupId)}/email`, { json: { email } })
    },
  })
}

/**
 * Joining through the invite (#352): a member at once, also of a closed group. The group, the
 * lists and every event query go stale — its members-only events are open to the user now.
 */
export function useAcceptGroupInvite(code: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () =>
      acceptGroupInviteSchema.parse(
        await api.post(`group-invites/${encodeURIComponent(code)}/accept`).json(),
      ),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: groupKeys.all() }),
        queryClient.invalidateQueries({ queryKey: ["events"] }),
      ]),
  })
}
