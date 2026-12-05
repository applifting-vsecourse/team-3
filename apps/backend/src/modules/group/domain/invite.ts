import type { Membership } from './group';
import type { MembershipError } from './membership';

/**
 * Pozvánka do skupiny odkazem (#352, B-095, US-28): an admin's link `/pozvanka-do-skupiny/:code`.
 * Whoever comes through it is a member once signed in, also of a closed group — no request, no
 * approval (PO 16. 11.: „pozvánka od správce se nemusí schvalovat“). One link per group; any
 * admin draws a new one, which stops the old, or revokes it. It works while the group recruits
 * nobody else too (team 5. 12., #618): the admin invites on purpose. The rules are pure, like
 * the membership rules, so every case is tested without a database.
 */

/**
 * 16 random bytes from a CSPRNG (128 bits, OWASP's size of an unguessable id) as base64url:
 * 22 characters, no group id or name in it — the same as the friend's invite (#406).
 */
export const GROUP_INVITE_CODE_BYTES = 16;
export const GROUP_INVITE_CODE_PATTERN = /^[A-Za-z0-9_-]{22}$/;

export const groupInviteCodeOf = (bytes: Uint8Array): string =>
  Buffer.from(bytes).toString('base64url');

/** #352 [návrh], team 5. 12.: a link is valid for 14 days, then the admin draws a new one. */
export const GROUP_INVITE_VALID_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

export const groupInviteExpiresAt = (now: Date): Date =>
  new Date(now.getTime() + GROUP_INVITE_VALID_DAYS * DAY_MS);

export const isGroupInviteExpired = (
  invite: { expiresAt: Date },
  now: Date,
): boolean => now.getTime() >= invite.expiresAt.getTime();

/**
 * Whether a code leads somewhere: an existing link that hasn't expired, of a group that is still
 * active. Anything else — a replaced or revoked code, an expired one, a deactivated group — is
 * the same 404, so the public lookup tells a guesser nothing.
 */
export const isGroupInviteUsable = (
  invite: { expiresAt: Date; groupStatus: 'active' | 'inactive' } | null,
  now: Date,
): boolean =>
  invite !== null &&
  invite.groupStatus === 'active' &&
  !isGroupInviteExpired(invite, now);

/**
 * Accepting the invite, for a usable link (#352):
 * - `create`: nobody in the group yet → an active member at once, also in a closed group;
 * - `approve`: their request waited → it is approved, the invite is the admin's „yes“;
 * - `unchanged`: a member or an admin already → nothing to write, a double click doesn't fail;
 * - `MEMBER_BLOCKED`: an admin blocked them (#63) — the link doesn't undo a block.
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
 * stay under it; a hijacked account can't send a flood from our domain.
 */
export const GROUP_INVITE_EMAILS_PER_DAY = 20;

export const groupInviteEmailsSince = (now: Date): Date =>
  new Date(now.getTime() - DAY_MS);

export const canSendGroupInviteEmail = (sentToday: number): boolean =>
  sentToday < GROUP_INVITE_EMAILS_PER_DAY;
