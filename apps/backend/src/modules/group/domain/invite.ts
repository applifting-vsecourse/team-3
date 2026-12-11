import type { Membership } from './group';
import type { MembershipError } from './membership';

/**
 * Pozvánka do skupiny (#352, B-095, US-28). Whoever comes through an admin's invite is a member
 * once signed in, also of a closed group — no request, no approval (PO 16. 11.: „pozvánka od
 * správce se nemusí schvalovat“). Two kinds, both at `/pozvanka-do-skupiny/:code`:
 *
 * - `link`: a link the admin copies and sends;
 * - `email`: the same link, sent by e-mail from the app.
 *
 * Both are one-time tokens (PO 6. 12., #742): valid 7 days, used up by the first person who joins
 * through it. Nothing to choose, no list to keep, no address stored — a forwarded invite lets in at
 * most one person, and only within the week.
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

/** Every invite is valid for a week (PO 6. 12.: „trvá odkaz 7 dní“). */
export const GROUP_INVITE_VALID_DAYS = 7;

/**
 * Unused links a group may have waiting at once: there is no list to revoke them from (PO 7. 12.),
 * so a hijacked admin account can't mint them without end. A whole team invited one by one in a
 * week stays under it.
 */
export const GROUP_INVITE_UNUSED_LINKS_MAX = 50;

export const groupInviteExpiresAt = (now: Date): Date =>
  new Date(now.getTime() + GROUP_INVITE_VALID_DAYS * DAY_MS);

export const isGroupInviteExpired = (
  invite: { expiresAt: Date },
  now: Date,
): boolean => now.getTime() >= invite.expiresAt.getTime();

/** The address as compared: trimmed, lower case (an address's domain ignores case). */
export const normalizeEmail = (email: string): string =>
  email.trim().toLowerCase();

/** A code as the invitee's lookup reads it. */
export type GroupInviteByCode = {
  kind: GroupInviteKind;
  id: string;
  groupId: string;
  groupStatus: 'active' | 'inactive' | 'hidden';
  expiresAt: Date;
  usedAt: Date | null;
  /** Who created it; it works only while they are an active admin (review #631). */
  createdById: string | null;
};

/**
 * Whether a code leads somewhere: an invite nobody used yet, not expired, of a group that is still
 * active. Anything else is the same 404, so the public lookup tells a guesser nothing.
 */
export const isGroupInviteUsable = (
  invite: GroupInviteByCode | null,
  now: Date,
): invite is GroupInviteByCode =>
  invite !== null &&
  invite.groupStatus === 'active' &&
  invite.usedAt === null &&
  !isGroupInviteExpired(invite, now);

/**
 * Accepting the invite, for a usable code (#352):
 * - `create`: nobody in the group yet → an active member at once, also in a closed group;
 * - `approve`: their request waited → it is approved, the invite is the admin's „yes“;
 * - `unchanged`: a member or an admin already → nothing written, the invite not used up;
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
 * Invites by e-mail per group in 24 hours (#352): a group's admins inviting a whole team stay
 * under it; a hijacked account can't send a flood from our domain. Used ones count too.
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
