import { useMutation, useQueryClient } from "@tanstack/react-query"

import { api } from "@/lib/api-client"
import { EVENTS_ROOT } from "@/lib/query-roots"

import {
  acceptGroupInviteSchema,
  groupEmailInviteSchema,
  groupInviteLinkSchema,
} from "@/features/groups/api/groupInviteSchemas"
import { groupKeys } from "@/features/groups/api/groupsQueryOptions"

const groupPath = (groupId: string) => `groups/${encodeURIComponent(groupId)}`

/**
 * „Vytvořit odkaz“ (#742): a one-time link valid 7 days, nothing to choose (PO 6. 12.); the
 * group's other links stay. Nothing lists them, so nothing refetches.
 */
export function useCreateGroupInviteLink(groupId: string) {
  return useMutation({
    mutationFn: async () =>
      groupInviteLinkSchema.parse(await api.post(`${groupPath(groupId)}/invite-links`).json()),
  })
}

/** „Poslat“ (#742): the same one-time link, by e-mail; the address isn't kept. */
export function useSendGroupInviteEmail(groupId: string) {
  return useMutation({
    mutationFn: async (email: string) =>
      groupEmailInviteSchema.parse(
        await api.post(`${groupPath(groupId)}/email-invites`, { json: { email } }).json(),
      ),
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
        queryClient.invalidateQueries({ queryKey: EVENTS_ROOT }),
      ]),
  })
}
