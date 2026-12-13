import { z } from "zod"

/** A one-time link just created (#742): POST /api/groups/:id/invite-links. */
export const groupInviteLinkSchema = z.object({
  url: z.string(),
  expiresAt: z.coerce.date(),
})
export type GroupInviteLink = z.infer<typeof groupInviteLinkSchema>

/** An invite sent by e-mail (#742): POST /api/groups/:id/email-invites; no address comes back. */
export const groupEmailInviteSchema = z.object({ expiresAt: z.coerce.date() })

/** Where a code leads (#352): GET /api/group-invites/:code. */
export const groupInviteLookupSchema = z.object({
  groupId: z.string(),
  expiresAt: z.coerce.date(),
})
export type GroupInviteLookup = z.infer<typeof groupInviteLookupSchema>

/**
 * The lookup's answer: a usable invite, or one that leads nowhere — with its group when it was a
 * real code of an active group, used up or expired (#742), so the page offers to ask to join.
 */
export type GroupInviteLookupResult =
  ({ isUsable: true } & GroupInviteLookup) | { isUsable: false; groupId: string | null }

/** The 404's body: `groupId` only for a real code of an active group (#742). */
const spentInviteSchema = z.object({ groupId: z.string().optional() })

export const spentInviteGroupIdOf = (data: unknown): string | null =>
  spentInviteSchema.safeParse(data).data?.groupId ?? null

export const acceptGroupInviteSchema = z.object({
  groupId: z.string(),
  status: z.literal("active"),
})
