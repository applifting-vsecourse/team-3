import { queryOptions } from "@tanstack/react-query"

import { api, HTTPError } from "@/lib/api-client"

import { groupKeys } from "@/features/groups/api/groupsQueryOptions"

import {
  groupEmailInvitesSchema,
  groupInviteLinksSchema,
  groupInviteLookupSchema,
  type GroupInviteLookup,
} from "./groupInviteSchemas"

export const groupInviteKeys = {
  // under the group's detail: only its admins read it, and leaving the group refreshes it
  links: (groupId: string) => [...groupKeys.detail(groupId), "invite-links"] as const,
  emails: (groupId: string) => [...groupKeys.detail(groupId), "invite-emails"] as const,
  lookup: (code: string) => ["group-invites", code] as const,
}

/** The group's shared links that still work, newest first (#352), for the management. */
export const groupInviteLinksQueryOptions = (groupId: string) =>
  queryOptions({
    queryKey: groupInviteKeys.links(groupId),
    queryFn: async () =>
      groupInviteLinksSchema.parse(
        await api.get(`groups/${encodeURIComponent(groupId)}/invite-links`).json(),
      ).links,
  })

/** The personal invites by e-mail that still wait (#352), for the management. */
export const groupEmailInvitesQueryOptions = (groupId: string) =>
  queryOptions({
    queryKey: groupInviteKeys.emails(groupId),
    queryFn: async () =>
      groupEmailInvitesSchema.parse(
        await api.get(`groups/${encodeURIComponent(groupId)}/email-invites`).json(),
      ).invites,
  })

/**
 * Where an invite code leads (#352). Any code that leads nowhere — unknown, replaced, revoked,
 * expired, used up, a deactivated group — is `null`, as the API answers them alike.
 */
export const groupInviteLookupQueryOptions = (code: string) =>
  queryOptions({
    queryKey: groupInviteKeys.lookup(code),
    queryFn: async (): Promise<GroupInviteLookup | null> => {
      try {
        return groupInviteLookupSchema.parse(
          await api.get(`group-invites/${encodeURIComponent(code)}`).json(),
        )
      } catch (error) {
        if (error instanceof HTTPError && error.response.status === 404) return null
        throw error
      }
    },
    staleTime: 60_000,
    retry: false,
  })
