import { z } from "zod"

/** The group's invite link as its admins see it (#352): GET/POST /api/groups/:id/invite. */
export const groupInviteSchema = z.object({
  code: z.string(),
  url: z.string(),
  expiresAt: z.coerce.date(),
  isExpired: z.boolean(),
})
export type GroupInvite = z.infer<typeof groupInviteSchema>

export const groupInviteStateSchema = z.object({ invite: groupInviteSchema.nullable() })

/** Where a code leads (#352): GET /api/group-invites/:code. */
export const groupInviteLookupSchema = z.object({
  groupId: z.string(),
  expiresAt: z.coerce.date(),
})
export type GroupInviteLookup = z.infer<typeof groupInviteLookupSchema>

export const acceptGroupInviteSchema = z.object({
  groupId: z.string(),
  status: z.literal("active"),
})
