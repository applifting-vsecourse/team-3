import { z } from "zod"

/** One row of the centre (#86): one upozornění, or several that say the same (#794). */
const notificationSchema = z.object({
  id: z.string(),
  type: z.string(),
  /** The sentence in pieces; the names of people, events and groups are `isStrong`. */
  parts: z.array(z.object({ text: z.string(), isStrong: z.boolean() })),
  /** Whom it is about, the photo only when they show it to the viewer; null for a thing. */
  person: z.object({ name: z.string(), photoKey: z.string().nullable() }).nullable(),
  /** Where a click leads, a path in this app (`/akce/…#zadosti`); null = nowhere. */
  path: z.string().nullable(),
  createdAt: z.coerce.date(),
  /** All the unread in the row: opening it reads them. */
  unreadIds: z.array(z.string()),
})
export type AppNotification = z.infer<typeof notificationSchema>

/** GET /api/notifications: the newest 20 rows, or the 20 after the row `before`. */
export const notificationListSchema = z.object({
  /** Without those in `waiting`. */
  items: z.array(notificationSchema),
  unreadCount: z.number().int().nonnegative(),
  /** Older ones follow (#596): ask for the page after the last one's id. */
  hasMore: z.boolean().default(false),
  /**
   * „Čeká na tebe“ (N13, #596): every one still waiting for the user — a request to their event
   * or group, for their friendship, a freed place they wait for. On the first page only.
   */
  waiting: z.array(notificationSchema).default([]),
  /** How many of `waiting` are unread: the bell's number. */
  waitingUnreadCount: z.number().int().nonnegative().default(0),
})

/**
 * GET /api/notifications/unread-count (#596): `count` is the bell's number, the unread that
 * still wait for the user; `unread` all unread, for „Označit vše jako přečtené“.
 */
export const unreadCountSchema = z.object({
  count: z.number().int().nonnegative(),
  unread: z.number().int().nonnegative(),
})

/** The bell's two numbers, as the cache keeps them. */
export type BellCounts = { waiting: number; unread: number }

/** GET/PATCH /api/notifications/email-preferences (PO-13): true = those e-mails go. */
export const emailPreferencesSchema = z.object({
  emailReminders: z.boolean(),
  emailEventUpdates: z.boolean(),
  emailRequests: z.boolean(),
  emailMessages: z.boolean(),
  /** „Promované akce v okolí“ (#104): at most one a week. */
  // off when missing, as the API and the database default it: an offer nobody asked for (review #579)
  emailRecommendations: z.boolean().default(false),
})
export type EmailPreferences = z.infer<typeof emailPreferencesSchema>
export type EmailGroup = keyof EmailPreferences

/** /api/email-unsubscribe/:token (QA-A059): the switch the e-mail's link is for. */
export const emailUnsubscribeSchema = z.object({
  group: z.enum([
    "emailReminders",
    "emailEventUpdates",
    "emailRequests",
    "emailMessages",
    "emailRecommendations",
  ]),
  isSubscribed: z.boolean(),
})
export type EmailUnsubscribe = z.infer<typeof emailUnsubscribeSchema>
