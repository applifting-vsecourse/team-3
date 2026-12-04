import { z } from "zod"

/** GET /api/invites/me: my link to share and how many joined through it (#406). */
export const myInviteSchema = z.object({
  code: z.string(),
  url: z.string(),
  joinedCount: z.number().int().nonnegative(),
})
export type MyInvite = z.infer<typeof myInviteSchema>

/**
 * GET /api/invites/:code: who invites, as their public profile shows them, and how many
 * upcoming public events they go to (at most 3, #554) — a number for the blurred „Kam jde“,
 * never the events.
 */
export const inviterSchema = z.object({
  id: z.string(),
  // #346: a visitor sees the inviter by the nickname alone
  nickname: z.string(),
  interests: z.array(z.string()),
  upcomingEventsCount: z.number().int().nonnegative(),
})
export type Inviter = z.infer<typeof inviterSchema>

/** POST /api/invites/:code/accept: how I stand to the inviter afterwards. */
export const inviteAnswerSchema = z.object({
  state: z.enum(["none", "outgoing", "incoming", "friends", "self"]),
})
