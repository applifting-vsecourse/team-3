/**
 * Pozvánka od kamaráda (#406, #554): a personal link `/pozvanka/:code` that opens the inviter's
 * profile. Whoever signs up through it ends the onboarding with a friend request to the
 * inviter, which the inviter accepts or rejects like any other (PO 29. 11.: „nedával bych
 * automaticky, že je schválena“; Discord: a friend shows up only once they accepted). No
 * rewards (brief §4). The rules here are pure, like the friendship rules they build on
 * (`friendship.ts`), so every case is tested without a database.
 */
import {
  decideRequest,
  friendshipState,
  type FriendshipRow,
  type FriendshipState,
} from '@/modules/friendship/domain/friendship';

/**
 * 16 random bytes from a CSPRNG (128 bits, the OWASP Session Management Cheat Sheet's size of
 * an unguessable id) as base64url: 22 characters of `A–Z a–z 0–9 - _`, no name, no e-mail,
 * no user id (Duolingo's invite links are an opaque code like this too).
 */
export const INVITE_CODE_BYTES = 16;
export const INVITE_CODE_PATTERN = /^[A-Za-z0-9_-]{22}$/;

export const inviteCodeOf = (bytes: Uint8Array): string =>
  Buffer.from(bytes).toString('base64url');

/**
 * How long after signing up an account counts as new: the onboarding offers the invite right
 * after the first sign-in, and an e-mail link may wait a few days. An older account that opens
 * a friend's link is no invited newcomer: it lands on the inviter's profile and sends an
 * ordinary friend request, and the inviter doesn't hear „joined through your invite“ about it
 * (Wise and Revolut count only new accounts).
 */
export const INVITE_NEW_ACCOUNT_DAYS = 14;
/** Sign-ups through one inviter's link per 24 hours; past it the code is quietly ignored (brief §4). */
export const INVITE_DAILY_LIMIT = 20;
const DAY_MS = 24 * 60 * 60 * 1000;

export const isNewAccount = (createdAt: Date, now: Date): boolean =>
  now.getTime() - createdAt.getTime() <= INVITE_NEW_ACCOUNT_DAYS * DAY_MS;

/** Since when sign-ups count towards today's limit of a code. */
export const inviteLimitSince = (now: Date): Date =>
  new Date(now.getTime() - DAY_MS);

/** The invitee as far as claiming the invite matters. */
export type InviteeAccount = { createdAt: Date; invitedById: string | null };

/**
 * Whether answering the invite claims the invitee for this inviter — once only:
 * - `claim`: a new account nobody invited yet, and the inviter hasn't had 20 sign-ups through
 *   their link in the last 24 hours: it is now the inviter's invitee, and the inviter hears of
 *   it once, together with the request if the answer sent one (`friend-invite-joined`);
 * - `ignored`: anything else — an older account, somebody's invitee already (also this
 *   inviter's: the onboarding answered once), or over the limit. The code is quietly ignored,
 *   and „Poslat žádost“ is an ordinary request that tells the inviter as one.
 */
export function inviteClaim(
  account: InviteeAccount,
  joinedToday: number,
  now: Date,
): 'claim' | 'ignored' {
  if (!isNewAccount(account.createdAt, now)) return 'ignored';
  if (account.invitedById !== null) return 'ignored';
  return joinedToday < INVITE_DAILY_LIMIT ? 'claim' : 'ignored';
}

/**
 * What „Poslat žádost“ in the onboarding's invite step does, from the invitee's side (#554):
 * always the ordinary „Přidat do přátel“ (`decideRequest`), never a friendship at once — the
 * inviter decides:
 * - `request` / `resend`: a request to the inviter, which waits for them;
 * - `accept`: the inviter asked first, so this is accepting their own request (both said yes);
 * - `none`: nothing to write — already friends, or my request waits already (also after the
 *   inviter quietly rejected it: the link doesn't undo their „no“).
 * `state` is how the invitee stands to the inviter afterwards.
 */
export type InviteDecision =
  | { ok: true; action: 'accept'; state: 'friends' }
  | { ok: true; action: 'request' | 'resend'; state: 'outgoing' }
  | { ok: true; action: 'none'; state: 'friends' | 'outgoing' }
  | { ok: false; refusal: 'SELF' };

export function decideInviteAccept(
  row: FriendshipRow | null,
  inviteeId: string,
  inviterId: string,
): InviteDecision {
  const state = friendshipState(row, inviteeId, inviterId);
  if (state === 'self') return { ok: false, refusal: 'SELF' };
  if (state === 'friends')
    return { ok: true, action: 'none', state: 'friends' };
  const request = decideRequest(row, inviteeId, inviterId);
  if (!request.ok) return { ok: true, action: 'none', state: 'outgoing' };
  if (request.action === 'accept')
    return { ok: true, action: 'accept', state: 'friends' };
  return {
    ok: true,
    action: request.action === 'create' ? 'request' : 'resend',
    state: 'outgoing',
  };
}

/**
 * How the invite's one notice to the inviter reads (#554): `requested` when the newcomer's
 * request now waits for them, `friends` when it accepted the inviter's own earlier request,
 * else `null` („Teď ne“, or the request ran into the daily limit) — just who joined.
 */
export type InviteJoinedFriendship = 'requested' | 'friends' | null;

export const inviteJoinedFriendship = (
  isRequested: boolean,
  state: FriendshipState,
): InviteJoinedFriendship =>
  !isRequested
    ? null
    : state === 'outgoing'
      ? 'requested'
      : state === 'friends'
        ? 'friends'
        : null;
