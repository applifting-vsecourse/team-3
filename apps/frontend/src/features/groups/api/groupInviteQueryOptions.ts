import { queryOptions } from "@tanstack/react-query"

import { api, HTTPError } from "@/lib/api-client"

import {
  groupInviteLookupSchema,
  spentInviteGroupIdOf,
  type GroupInviteLookupResult,
} from "./groupInviteSchemas"

export const groupInviteKeys = {
  lookup: (code: string) => ["group-invites", code] as const,
}

/**
 * Where an invite code leads (#352). Any code that leads nowhere — unknown, used up, expired, a
 * deactivated group — is not usable, as the API answers them alike; a real one of an active group
 * still names it (#742).
 */
export const groupInviteLookupQueryOptions = (code: string) =>
  queryOptions({
    queryKey: groupInviteKeys.lookup(code),
    queryFn: async (): Promise<GroupInviteLookupResult> => {
      try {
        const invite = groupInviteLookupSchema.parse(
          await api.get(`group-invites/${encodeURIComponent(code)}`).json(),
        )
        return { isUsable: true, ...invite }
      } catch (error) {
        if (error instanceof HTTPError && error.response.status === 404) {
          return { isUsable: false, groupId: spentInviteGroupIdOf(error.data) }
        }
        throw error
      }
    },
    staleTime: 60_000,
    retry: false,
  })
