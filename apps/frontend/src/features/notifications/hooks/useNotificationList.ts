import { useEffect } from "react"
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query"

import {
  notificationKeys,
  notificationListQueryOptions,
} from "@/features/notifications/api/notificationsQueryOptions"
import type { BellCounts } from "@/features/notifications/api/notificationsSchemas"

/** The centre's list, all the pages loaded so far; it keeps the bell's number in step. */
export function useNotificationList(viewerId: string) {
  const query = useInfiniteQuery(notificationListQueryOptions(viewerId))
  const queryClient = useQueryClient()
  const first = query.data?.pages[0]
  const unread = first?.unreadCount
  const waiting = first?.waitingUnreadCount
  // the bell asks once a minute; the list's own counts are fresher, so the two agree
  useEffect(() => {
    if (unread !== undefined && waiting !== undefined) {
      queryClient.setQueryData<BellCounts>(notificationKeys.unreadCount(viewerId), {
        waiting,
        unread,
      })
    }
  }, [queryClient, viewerId, unread, waiting])
  return {
    query,
    waiting: first?.waiting ?? [],
    items: query.data?.pages.flatMap((page) => page.items) ?? [],
  }
}
