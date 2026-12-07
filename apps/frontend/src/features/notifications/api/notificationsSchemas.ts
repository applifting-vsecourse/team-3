import { z } from "zod"

/** One upozornění (#86): its short line, where it leads and whether it is read. */
const notificationSchema = z.object({
  id: z.string(),
  type: z.string(),
  /** The first line of the matching e-mail, as the API stored it. */
  text: z.string(),
  /** Where a click leads, a path in this app (`/akce/…#zadosti`, `/profil/pratele?tab=zadosti`). */
  path: z.string(),
  createdAt: z.coerce.date(),
  /** null = unread. */
  readAt: z.coerce.date().nullable(),
})
export type AppNotification = z.infer<typeof notificationSchema>

/** GET /api/notifications: the newest 50 and how many of all of them are unread. */
export const notificationListSchema = z.object({
  items: z.array(notificationSchema),
  unreadCount: z.number().int().nonnegative(),
})
export type NotificationList = z.infer<typeof notificationListSchema>

/** GET /api/notifications/unread-count: the bell's number. */
export const unreadCountSchema = z.object({ count: z.number().int().nonnegative() })

/** GET/PATCH /api/notifications/email-preferences (PO-13): true = those e-mails go. */
export const emailPreferencesSchema = z.object({
  emailReminders: z.boolean(),
  emailEventUpdates: z.boolean(),
  emailRequests: z.boolean(),
  emailMessages: z.boolean(),
  /** „Propagované akce v okolí“ (#104): at most one a week. */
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
