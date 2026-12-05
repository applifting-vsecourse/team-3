import { z } from "zod"

/** How long a shared link is valid and how many may join through it (#352, team 5. 12.). */
export const INVITE_VALID_DAYS = [1, 7, 14] as const
export const INVITE_MAX_USES = [1, 5, 10, 25] as const
export type InviteValidDays = (typeof INVITE_VALID_DAYS)[number]
export type InviteMaxUses = (typeof INVITE_MAX_USES)[number]
export const DEFAULT_VALID_DAYS: InviteValidDays = 7
export const DEFAULT_MAX_USES: InviteMaxUses = 10
export type InviteOptions = { validDays: InviteValidDays; maxUses: InviteMaxUses }

/** The group's shared link as its admins see it (#352): GET/POST /api/groups/:id/invite. */
export const groupInviteSchema = z.object({
  code: z.string(),
  url: z.string(),
  expiresAt: z.coerce.date(),
  isExpired: z.boolean(),
  maxUses: z.number(),
  useCount: z.number(),
  isUsedUp: z.boolean(),
})
export type GroupInvite = z.infer<typeof groupInviteSchema>

export const groupInviteStateSchema = z.object({ invite: groupInviteSchema.nullable() })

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
