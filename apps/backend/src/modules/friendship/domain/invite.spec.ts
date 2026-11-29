import type { FriendshipRow } from '@/modules/friendship/domain/friendship';
import {
  decideInviteAccept,
  INVITE_CODE_PATTERN,
  INVITE_DAILY_LIMIT,
  inviteClaim,
  inviteCodeOf,
  inviteJoinedFriendship,
  inviteLimitSince,
  isNewAccount,
} from './invite';

const NEW = 'invitee';
const INVITER = 'inviter';
const now = new Date('2026-11-23T10:00:00.000Z');
const daysAgo = (days: number): Date =>
  new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
const row = (
  requesterId: string,
  addresseeId: string,
  status: FriendshipRow['status'],
): FriendshipRow => ({ requesterId, addresseeId, status });

describe('invite code (#406)', () => {
  it('is 16 random bytes as 22 characters of base64url, nothing personal', () => {
    const code = inviteCodeOf(new Uint8Array(16).fill(255));
    expect(code).toBe('_____________________w');
    expect(code).toMatch(INVITE_CODE_PATTERN);
  });

  it.each(['', 'short', 'q3Zr1hXkE0bLw9yT2vNcA!', `${'a'.repeat(22)}/`])(
    'refuses %p',
    (code) => {
      expect(INVITE_CODE_PATTERN.test(code)).toBe(false);
    },
  );
});

describe('isNewAccount (#406)', () => {
  it('is new for 14 days after signing up', () => {
    expect(isNewAccount(daysAgo(0), now)).toBe(true);
    expect(isNewAccount(daysAgo(14), now)).toBe(true);
    expect(isNewAccount(daysAgo(15), now)).toBe(false);
  });

  it('counts the daily limit over the last 24 hours', () => {
    expect(inviteLimitSince(now)).toEqual(daysAgo(1));
  });
});

describe('inviteClaim (#406)', () => {
  const fresh = { createdAt: daysAgo(0), invitedById: null };

  it('a new account nobody invited becomes the inviter’s', () => {
    expect(inviteClaim(fresh, 0, now)).toBe('claim');
    expect(inviteClaim(fresh, INVITE_DAILY_LIMIT - 1, now)).toBe('claim');
  });

  it('claims once only: answered before (also for this inviter), the code is ignored', () => {
    expect(inviteClaim({ ...fresh, invitedById: INVITER }, 0, now)).toBe(
      'ignored',
    );
    expect(inviteClaim({ ...fresh, invitedById: 'other' }, 0, now)).toBe(
      'ignored',
    );
  });

  it('ignores the code for an older account', () => {
    expect(
      inviteClaim({ createdAt: daysAgo(30), invitedById: null }, 0, now),
    ).toBe('ignored');
  });

  it('ignores the code past 20 sign-ups per inviter per day', () => {
    expect(inviteClaim(fresh, INVITE_DAILY_LIMIT, now)).toBe('ignored');
  });
});

describe('decideInviteAccept (#406, #554: a request, never friends at once)', () => {
  it('refuses one’s own invite', () => {
    expect(decideInviteAccept(null, INVITER, INVITER)).toEqual({
      ok: false,
      refusal: 'SELF',
    });
  });

  it('already friends: nothing to write', () => {
    expect(
      decideInviteAccept(row(INVITER, NEW, 'accepted'), NEW, INVITER),
    ).toEqual({ ok: true, action: 'none', state: 'friends' });
  });

  it('no row: a request that waits for the inviter, not a friendship', () => {
    expect(decideInviteAccept(null, NEW, INVITER)).toEqual({
      ok: true,
      action: 'request',
      state: 'outgoing',
    });
  });

  it('the inviter already asks: accepting their request (both said yes)', () => {
    expect(
      decideInviteAccept(row(INVITER, NEW, 'pending'), NEW, INVITER),
    ).toEqual({ ok: true, action: 'accept', state: 'friends' });
  });

  it('I rejected the inviter before: my own request', () => {
    expect(
      decideInviteAccept(row(INVITER, NEW, 'rejected'), NEW, INVITER),
    ).toEqual({ ok: true, action: 'resend', state: 'outgoing' });
  });

  it.each(['pending', 'rejected'] as const)(
    'my request waits (%s): nothing to write, the inviter’s „no“ stands',
    (status) => {
      expect(
        decideInviteAccept(row(NEW, INVITER, status), NEW, INVITER),
      ).toEqual({ ok: true, action: 'none', state: 'outgoing' });
    },
  );
});

describe('inviteJoinedFriendship (#554)', () => {
  it('a request written: it waits for the inviter', () => {
    expect(inviteJoinedFriendship(true, 'outgoing')).toBe('requested');
  });

  it('the inviter’s own request accepted: friends', () => {
    expect(inviteJoinedFriendship(true, 'friends')).toBe('friends');
  });

  it.each([
    [false, 'none'],
    [false, 'outgoing'],
    [false, 'friends'],
    [true, 'none'],
  ] as const)(
    'nothing written by this answer (%p, %p): just who joined',
    (isRequested, state) => {
      expect(inviteJoinedFriendship(isRequested, state)).toBeNull();
    },
  );
});
