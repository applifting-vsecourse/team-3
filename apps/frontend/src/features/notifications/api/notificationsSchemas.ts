import { z } from "zod"

import { personSchema } from "@/lib/person"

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

/**
 * What the buttons of a „Čeká na tebe“ row decide (N13, #596): whose request (`person`, named as
 * the viewer may see them, #346), to what — the event, the group, or for a friendship the person
 * who asked. `recruitingPaused`: a group that doesn't take new members now (#606).
 */
const waitingDecisionSchema = z.object({
  kind: z.enum(["event", "group", "friend"]),
  targetId: z.string(),
  person: personSchema,
  recruitingPaused: z.boolean().default(false),
})
export type WaitingDecision = z.infer<typeof waitingDecisionSchema>

/** A „Čeká na tebe“ row; no decision = only a link (a freed place). */
const waitingNotificationSchema = notificationSchema.extend({
  decision: waitingDecisionSchema.nullable().default(null),
})
export type WaitingNotification = z.infer<typeof waitingNotificationSchema>

/** GET /api/notifications: the newest 50 (or the 50 before `before`) and how many of all of them are unread. */
export const notificationListSchema = z.object({
  items: z.array(notificationSchema),
  unreadCount: z.number().int().nonnegative(),
  /** Older ones follow (#596): ask for the page after the last one's id. */
  hasMore: z.boolean().default(false),
  /**
   * „Čeká na tebe“ (N13, #596): every one still waiting for the user — a request to their event
   * or group, for their friendship, a freed place they wait for — also older than `items`.
   */
  waiting: z.array(waitingNotificationSchema).default([]),
  /** How many of `waiting` are unread: the bell's number. */
  waitingUnreadCount: z.number().int().nonnegative().default(0),
})
export type NotificationList = z.infer<typeof notificationListSchema>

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
  emailRecap: z.boolean().default(true),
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
    "emailRecap",
  ]),
  isSubscribed: z.boolean(),
})
export type EmailUnsubscribe = z.infer<typeof emailUnsubscribeSchema>
