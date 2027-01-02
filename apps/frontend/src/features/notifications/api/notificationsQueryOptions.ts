import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query"

import { api } from "@/lib/api-client"
import { NOTIFICATIONS_ROOT } from "@/lib/query-roots"

import {
  emailPreferencesSchema,
  notificationListSchema,
  unreadCountSchema,
  type BellCounts,
} from "./notificationsSchemas"

// private data: keyed by its owner, so nobody else gets it from the cache
export const notificationKeys = {
  all: () => NOTIFICATIONS_ROOT,
  list: (viewerId: string) => [...notificationKeys.all(), "list", viewerId] as const,
  unreadCount: (viewerId: string) => [...notificationKeys.all(), "unread", viewerId] as const,
  emailPreferences: (viewerId: string) =>
    [...notificationKeys.all(), "email-preferences", viewerId] as const,
}

/** How often the bell asks while the tab is open; a return to the tab asks at once too. */
export const UNREAD_REFRESH_MS = 60_000

/**
 * The centre (#86): the newest rows, and the older ones page by page (#596), each after the last
 * row of the one before. The bell's panel and the page share it, so what one loaded the other has.
 */
export const notificationListQueryOptions = (viewerId: string) =>
  infiniteQueryOptions({
    queryKey: notificationKeys.list(viewerId),
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) =>
      notificationListSchema.parse(
        await api
          .get("notifications", pageParam ? { searchParams: { before: pageParam } } : undefined)
          .json(),
      ),
    getNextPageParam: (last) => (last.hasMore ? last.items.at(-1)?.id : undefined),
  })

/**
 * The bell (Figma Zvonek, #596): how many unread still wait for the user (its number) and how
 * many are unread at all („Označit vše“). Counts, no list, asked for every minute.
 */
export const unreadCountQueryOptions = (viewerId: string) =>
  queryOptions({
    queryKey: notificationKeys.unreadCount(viewerId),
    queryFn: async (): Promise<BellCounts> => {
      const { count, unread } = unreadCountSchema.parse(
        await api.get("notifications/unread-count").json(),
      )
      return { waiting: count, unread }
    },
    refetchInterval: UNREAD_REFRESH_MS,
  })

/** The e-mail switches on /profil/nastaveni (PO-13). */
export const emailPreferencesQueryOptions = (viewerId: string) =>
  queryOptions({
    queryKey: notificationKeys.emailPreferences(viewerId),
    queryFn: async () =>
      emailPreferencesSchema.parse(await api.get("notifications/email-preferences").json()),
  })
