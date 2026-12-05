import { useMutation, useQueryClient } from "@tanstack/react-query"

import { api } from "@/lib/api-client"

import { groupInviteKeys } from "@/features/groups/api/groupInviteQueryOptions"
import {
  acceptGroupInviteSchema,
  groupEmailInviteSchema,
  groupInviteLinkSchema,
  type InviteLinkOptions,
} from "@/features/groups/api/groupInviteSchemas"
import { groupKeys } from "@/features/groups/api/groupsQueryOptions"

const linksPath = (groupId: string) => `groups/${encodeURIComponent(groupId)}/invite-links`
const emailsPath = (groupId: string) => `groups/${encodeURIComponent(groupId)}/email-invites`

/**
 * „Vytvořit odkaz“ (#352): one more link, valid the hours typed, for as many people as typed;
 * the group's other links stay (team 5. 12.).
 */
export function useCreateGroupInviteLink(groupId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (options: InviteLinkOptions) =>
      groupInviteLinkSchema.parse(await api.post(linksPath(groupId), { json: options }).json()),
    onSettled: () => queryClient.invalidateQueries({ queryKey: groupInviteKeys.links(groupId) }),
  })
}

/** „Zneplatnit“ at one link, any admin's (#352): nobody joins through it any more. */
export function useRevokeGroupInviteLink(groupId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (linkId: string) => {
      await api.delete(`${linksPath(groupId)}/${encodeURIComponent(linkId)}`)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: groupInviteKeys.links(groupId) }),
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
      groupEmailInviteSchema.parse(await api.post(emailsPath(groupId), { json: { email } }).json()),
    onSettled: () => queryClient.invalidateQueries({ queryKey: groupInviteKeys.emails(groupId) }),
  })
}

/** „Zrušit“ at a waiting personal invite (#352): its link stops working. */
export function useRevokeGroupEmailInvite(groupId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (inviteId: string) => {
      await api.delete(`${emailsPath(groupId)}/${encodeURIComponent(inviteId)}`)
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
