import { useQueryClient } from "@tanstack/react-query"

import { groupMembersQueryOptions } from "@/features/groups/api/groupsQueryOptions"

/**
 * How many requests wait in the group right now, asked at the moment of the save, not taken from
 * what the page loaded (QA-A318): a request may have come since, or the list never loaded. Null
 * when it can't be told, so the caller asks anyway rather than approve them unwarned.
 */
export function useFreshRequestCount(groupId: string) {
  const queryClient = useQueryClient()
  return async (): Promise<number | null> => {
    try {
      const members = await queryClient.fetchQuery({
        ...groupMembersQueryOptions(groupId),
        staleTime: 0,
      })
      return members.requests.length
    } catch {
      return null
    }
  }
}
