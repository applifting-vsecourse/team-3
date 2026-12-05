import { useMutation, useQueryClient } from "@tanstack/react-query"

import { api } from "@/lib/api-client"

import { groupInviteKeys } from "@/features/groups/api/groupInviteQueryOptions"
import {
  acceptGroupInviteSchema,
  groupEmailInviteSchema,
  groupInviteSchema,
  type InviteOptions,
} from "@/features/groups/api/groupInviteSchemas"
import { groupKeys } from "@/features/groups/api/groupsQueryOptions"

const invitePath = (groupId: string) => `groups/${encodeURIComponent(groupId)}/invite`

/**
 * „Vytvořit odkaz“ / „Vytvořit nový odkaz“ (#352): valid the days chosen, for as many people as
 * chosen; the old one stops at once.
 */
export function useCreateGroupInvite(groupId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (options: InviteOptions) =>
      groupInviteSchema.parse(await api.post(invitePath(groupId), { json: options }).json()),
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

/**
 * „Poslat pozvánku“ (#352): a personal invite, used once and only by an account on the address;
 * the list of waiting invites refetches.
 */
export function useSendGroupInviteEmail(groupId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (email: string) =>
      groupEmailInviteSchema.parse(
        await api.post(`${invitePath(groupId)}/email`, { json: { email } }).json(),
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: groupInviteKeys.emails(groupId) }),
  })
}

/** „Zrušit“ at a waiting personal invite (#352): its link stops working. */
export function useRevokeGroupEmailInvite(groupId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (inviteId: string) => {
      await api.delete(`${invitePath(groupId)}/emails/${encodeURIComponent(inviteId)}`)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: groupInviteKeys.emails(groupId) }),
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
