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
  history: (viewerId: string) => [...notificationKeys.all(), "history", viewerId] as const,
  unreadCount: (viewerId: string) => [...notificationKeys.all(), "unread", viewerId] as const,
  emailPreferences: (viewerId: string) =>
    [...notificationKeys.all(), "email-preferences", viewerId] as const,
}

/** How often the bell asks while the tab is open; a return to the tab asks at once too. */
export const UNREAD_REFRESH_MS = 60_000

/** The centre (#86, Figma C-07, C-07d): the newest 50, newest first. */
export const notificationListQueryOptions = (viewerId: string) =>
  queryOptions({
    queryKey: notificationKeys.list(viewerId),
    queryFn: async () => notificationListSchema.parse(await api.get("notifications").json()),
  })

/**
 * The history (#596): the pages of 50 after the centre's newest 50, starting from the last one
 * shown there (`firstBefore`). Under `notificationKeys.all()`, so marking read refreshes it too.
 */
export const notificationHistoryQueryOptions = (viewerId: string, firstBefore: string) =>
  infiniteQueryOptions({
    queryKey: [...notificationKeys.history(viewerId), firstBefore],
    initialPageParam: firstBefore,
    queryFn: async ({ pageParam }) =>
      notificationListSchema.parse(
        await api.get("notifications", { searchParams: { before: pageParam } }).json(),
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
