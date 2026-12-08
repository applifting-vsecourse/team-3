import type { Membership } from './group';
import type { MembershipError } from './membership';

/**
 * Pozvánka do skupiny (#352, B-095, US-28). Whoever comes through an admin's invite is a member
 * once signed in, also of a closed group — no request, no approval (PO 16. 11.: „pozvánka od
 * správce se nemusí schvalovat“). Two kinds, both at `/pozvanka-do-skupiny/:code`:
 *
 * - `link`: a shared link, for a team chat. A forwarded link lets anyone in, so the admin chooses
 *   how long it is valid and how many people may join through it (team 5. 12.). A group may have
 *   several side by side — another admin's new link stops none of them.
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

/**
 * How long a shared link is valid, as the admin types it (team 5. 12.): from an hour to 14 days,
 * a week by default. In hours, so „2 hodiny“ and „3 dny“ are one number for the API.
 */
export const GROUP_INVITE_MIN_HOURS = 1;
export const GROUP_INVITE_MAX_HOURS = 14 * 24;
export const GROUP_INVITE_DEFAULT_HOURS = 7 * 24;

/** How many people may join through a shared link, as the admin types it: 1–50, ten by default. */
export const GROUP_INVITE_MIN_USES = 1;
export const GROUP_INVITE_MAX_USES = 50;
export const GROUP_INVITE_DEFAULT_USES = 10;

/** Links a group may have working at once (review #631): the list stays readable. */
export const GROUP_INVITE_ACTIVE_LINKS_MAX = 20;

/** A personal invite by e-mail is valid for 14 days (#352 [návrh]). */
export const GROUP_EMAIL_INVITE_VALID_DAYS = 14;

const HOUR_MS = 60 * 60 * 1000;

export const groupInviteExpiresAt = (now: Date, hours: number): Date =>
  new Date(now.getTime() + hours * HOUR_MS);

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
      id: string;
      groupId: string;
      groupStatus: 'active' | 'inactive' | 'hidden';
      expiresAt: Date;
      useCount: number;
      maxUses: number;
      /** Who created it; the link works only while they are an active admin (review #631). */
      createdById: string | null;
    }
  | {
      kind: 'email';
      id: string;
      groupId: string;
      groupStatus: 'active' | 'inactive' | 'hidden';
      expiresAt: Date;
      /** Null once it was used, revoked or expired: the address is kept only while it waits. */
      email: string | null;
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
  (invite.email !== null &&
    normalizeEmail(accountEmail) === normalizeEmail(invite.email));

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

/**
 * Invites by e-mail one person sends in 24 hours, over all their groups (QA-A024): the group's
 * limit alone let one account found 20 groups and send 400 e-mails an hour from our domain.
 * Luma and Meetup cap invites per account and day too.
 */
export const SENDER_INVITE_EMAILS_PER_DAY = 30;

export const canSenderSendInviteEmail = (sentToday: number): boolean =>
  sentToday < SENDER_INVITE_EMAILS_PER_DAY;
