import { z } from "zod"

/**
 * How long a shared link is valid and how many may join through it, as the admin types them
 * (#352, team 5. 12.): 1 hour to 14 days, 1–50 people; a week and ten by default.
 */
export const INVITE_MIN_HOURS = 1
export const INVITE_MAX_HOURS = 14 * 24
export const INVITE_MIN_USES = 1
export const INVITE_MAX_USES = 50
export type InviteLinkOptions = { validHours: number; maxUses: number }

/** A shared link as the group's admins see it (#352): GET/POST /api/groups/:id/invite-links. */
export const groupInviteLinkSchema = z.object({
  id: z.string(),
  code: z.string(),
  url: z.string(),
  expiresAt: z.coerce.date(),
  maxUses: z.number(),
  useCount: z.number(),
  /** #346: the nickname; null when the account is gone */
  createdBy: z.object({ id: z.string(), nickname: z.string() }).nullable(),
})
export type GroupInviteLink = z.infer<typeof groupInviteLinkSchema>

export const groupInviteLinksSchema = z.object({ links: z.array(groupInviteLinkSchema) })

/** A personal invite by e-mail that still waits (#352). */
export const groupEmailInviteSchema = z.object({
  id: z.string(),
  email: z.string(),
  expiresAt: z.coerce.date(),
})
export type GroupEmailInvite = z.infer<typeof groupEmailInviteSchema>

export const groupEmailInvitesSchema = z.object({ invites: z.array(groupEmailInviteSchema) })

/** Where a code leads (#352): GET /api/group-invites/:code. */
export const groupInviteLookupSchema = z.object({
  groupId: z.string(),
  expiresAt: z.coerce.date(),
  /** `email`: personal, only for an account on the address it was sent to. */
  kind: z.enum(["link", "email"]),
})
export type GroupInviteLookup = z.infer<typeof groupInviteLookupSchema>

export const acceptGroupInviteSchema = z.object({
  groupId: z.string(),
  status: z.literal("active"),
})
