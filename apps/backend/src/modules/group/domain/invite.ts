import type { Membership } from './group';
import type { MembershipError } from './membership';

/**
 * Pozvánka do skupiny (#352, B-095, US-28). Whoever comes through an admin's invite is a member
 * once signed in, also of a closed group — no request, no approval (PO 16. 11.: „pozvánka od
 * správce se nemusí schvalovat“). Two kinds, both at `/pozvanka-do-skupiny/:code`:
 *
 * - `link`: the group's one shared link, for a team chat. A forwarded link lets anyone in, so the
 *   admin chooses how long it is valid and how many people may join through it (team 5. 12.);
 *   a new link stops the old one and starts counting again.
 * - `email`: a personal invite, one code per address, used once and only by an account on that
 *   address — a forwarded e-mail lets nobody else in (team 5. 12.).
 *
 * Both work while the group recruits nobody else (#618, team 5. 12.): the admin invites on
 * purpose. The rules are pure, like the membership rules, so every case is tested without a
 * database.
 */
export type GroupInviteKind = 'link' | 'email';

/**
 * 16 random bytes from a CSPRNG (128 bits, OWASP's size of an unguessable id) as base64url:
 * 22 characters, no group id, name or address in it — the same as the friend's invite (#406).
 */
export const GROUP_INVITE_CODE_BYTES = 16;
export const GROUP_INVITE_CODE_PATTERN = /^[A-Za-z0-9_-]{22}$/;

export const groupInviteCodeOf = (bytes: Uint8Array): string =>
  Buffer.from(bytes).toString('base64url');

const DAY_MS = 24 * 60 * 60 * 1000;

/** How long a shared link is valid, as the admin chooses (team 5. 12.); a week by default. */
export const GROUP_INVITE_VALID_DAYS_OPTIONS = [1, 7, 14] as const;
export type GroupInviteValidDays =
  (typeof GROUP_INVITE_VALID_DAYS_OPTIONS)[number];
export const GROUP_INVITE_DEFAULT_VALID_DAYS: GroupInviteValidDays = 7;

/** How many people may join through a shared link (team 5. 12.); ten by default. */
export const GROUP_INVITE_MAX_USES_OPTIONS = [1, 5, 10, 25] as const;
export type GroupInviteMaxUses = (typeof GROUP_INVITE_MAX_USES_OPTIONS)[number];
export const GROUP_INVITE_DEFAULT_MAX_USES: GroupInviteMaxUses = 10;

/** A personal invite by e-mail is valid for 14 days (#352 [návrh]). */
export const GROUP_EMAIL_INVITE_VALID_DAYS = 14;

export const groupInviteExpiresAt = (now: Date, days: number): Date =>
  new Date(now.getTime() + days * DAY_MS);

export const isGroupInviteExpired = (
  invite: { expiresAt: Date },
  now: Date,
): boolean => now.getTime() >= invite.expiresAt.getTime();

/** A shared link nobody more may join through. */
export const isGroupInviteUsedUp = (invite: {
  useCount: number;
  maxUses: number;
}): boolean => invite.useCount >= invite.maxUses;

/** The address as stored and compared: trimmed, lower case (an address's domain ignores case). */
export const normalizeEmail = (email: string): string =>
  email.trim().toLowerCase();

/** A code as the invitee's lookup reads it. */
export type GroupInviteByCode =
  | {
      kind: 'link';
      groupId: string;
      groupStatus: 'active' | 'inactive';
      expiresAt: Date;
      useCount: number;
      maxUses: number;
    }
  | {
      kind: 'email';
      id: string;
      groupId: string;
      groupStatus: 'active' | 'inactive';
      expiresAt: Date;
      email: string;
      usedAt: Date | null;
      revokedAt: Date | null;
    };

/**
 * Whether a code leads somewhere: a link that hasn't expired nor been used up, or a personal
 * invite neither used, revoked nor expired, of a group that is still active. Anything else is the
 * same 404, so the public lookup tells a guesser nothing.
 */
export const isGroupInviteUsable = (
  invite: GroupInviteByCode | null,
  now: Date,
): invite is GroupInviteByCode => {
  if (!invite || invite.groupStatus !== 'active') return false;
  if (isGroupInviteExpired(invite, now)) return false;
  return invite.kind === 'link'
    ? !isGroupInviteUsedUp(invite)
    : invite.usedAt === null && invite.revokedAt === null;
};

/**
 * A personal invite works only for an account on its address (team 5. 12.): a forwarded e-mail
 * lets nobody else in. A shared link works for anyone.
 */
export const isInviteForAccount = (
  invite: GroupInviteByCode,
  accountEmail: string,
): boolean =>
  invite.kind === 'link' ||
  normalizeEmail(accountEmail) === normalizeEmail(invite.email);

/**
 * Accepting the invite, for a usable code (#352):
 * - `create`: nobody in the group yet → an active member at once, also in a closed group;
 * - `approve`: their request waited → it is approved, the invite is the admin's „yes“;
 * - `unchanged`: a member or an admin already → nothing written, nothing used up;
 * - `MEMBER_BLOCKED`: an admin blocked them (#63) — an invite doesn't undo a block.
 */
export function decideInviteJoin(
  existing: Membership | null,
):
  | { kind: 'create' | 'approve' | 'unchanged' }
  | { kind: 'error'; error: Extract<MembershipError, 'MEMBER_BLOCKED'> } {
  if (!existing) return { kind: 'create' };
  if (existing.status === 'blocked')
    return { kind: 'error', error: 'MEMBER_BLOCKED' };
  if (existing.status === 'pending') return { kind: 'approve' };
  return { kind: 'unchanged' };
}

/**
 * Invites by e-mail per group in 24 hours (#352 [návrh]): a group's admins inviting a whole team
 * stay under it; a hijacked account can't send a flood from our domain. Revoked and used ones
 * count too, so revoking doesn't reset the limit.
 */
export const GROUP_INVITE_EMAILS_PER_DAY = 20;

export const groupInviteEmailsSince = (now: Date): Date =>
  new Date(now.getTime() - DAY_MS);

export const canSendGroupInviteEmail = (sentToday: number): boolean =>
  sentToday < GROUP_INVITE_EMAILS_PER_DAY;
