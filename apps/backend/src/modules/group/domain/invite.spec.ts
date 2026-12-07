import {
  canSenderSendInviteEmail,
  canSendGroupInviteEmail,
  decideInviteJoin,
  GROUP_INVITE_CODE_PATTERN,
  GROUP_INVITE_EMAILS_PER_DAY,
  groupInviteCodeOf,
  groupInviteEmailsSince,
  groupInviteExpiresAt,
  isGroupInviteExpired,
  isGroupInviteUsable,
  isGroupInviteUsedUp,
  isInviteForAccount,
  normalizeEmail,
  SENDER_INVITE_EMAILS_PER_DAY,
  type GroupInviteByCode,
} from './invite';

const now = new Date('2026-12-05T12:00:00Z');
const inAWeek = new Date('2026-12-12T12:00:00Z');

const link = (
  patch: Partial<Extract<GroupInviteByCode, { kind: 'link' }>> = {},
): GroupInviteByCode => ({
  kind: 'link',
  id: 'l1',
  groupId: 'g1',
  groupStatus: 'active',
  expiresAt: inAWeek,
  useCount: 0,
  maxUses: 10,
  createdById: 'admin',
  ...patch,
});

const personal = (
  patch: Partial<Extract<GroupInviteByCode, { kind: 'email' }>> = {},
): GroupInviteByCode => ({
  kind: 'email',
  id: 'i1',
  groupId: 'g1',
  groupStatus: 'active',
  expiresAt: inAWeek,
  email: 'eva@example.cz',
  usedAt: null,
  revokedAt: null,
  ...patch,
});

describe('group invite (#352)', () => {
  it('draws a 22-character base64url code from 16 bytes', () => {
    const code = groupInviteCodeOf(new Uint8Array(16).fill(255));
    expect(code).toHaveLength(22);
    expect(GROUP_INVITE_CODE_PATTERN.test(code)).toBe(true);
  });

  it('is valid for the hours chosen, until that very moment', () => {
    expect(groupInviteExpiresAt(now, 7 * 24)).toEqual(inAWeek);
    expect(groupInviteExpiresAt(now, 2).toISOString()).toBe(
      '2026-12-05T14:00:00.000Z',
    );
    expect(
      isGroupInviteExpired(
        { expiresAt: inAWeek },
        new Date(inAWeek.getTime() - 1),
      ),
    ).toBe(false);
    expect(isGroupInviteExpired({ expiresAt: inAWeek }, inAWeek)).toBe(true);
  });

  it('a link is used up once as many joined as the admin allowed', () => {
    expect(isGroupInviteUsedUp({ useCount: 9, maxUses: 10 })).toBe(false);
    expect(isGroupInviteUsedUp({ useCount: 10, maxUses: 10 })).toBe(true);
  });

  describe('isGroupInviteUsable', () => {
    it('a link leads to an active group until it expires or is used up', () => {
      expect(isGroupInviteUsable(link(), now)).toBe(true);
      expect(isGroupInviteUsable(link({ useCount: 10 }), now)).toBe(false);
      expect(isGroupInviteUsable(link({ expiresAt: now }), now)).toBe(false);
      expect(isGroupInviteUsable(link({ groupStatus: 'inactive' }), now)).toBe(
        false,
      );
    });

    it('a personal invite works once, until revoked or expired', () => {
      expect(isGroupInviteUsable(personal(), now)).toBe(true);
      expect(isGroupInviteUsable(personal({ usedAt: now }), now)).toBe(false);
      expect(isGroupInviteUsable(personal({ revokedAt: now }), now)).toBe(
        false,
      );
      expect(isGroupInviteUsable(personal({ expiresAt: now }), now)).toBe(
        false,
      );
    });

    it('no code leads nowhere', () => {
      expect(isGroupInviteUsable(null, now)).toBe(false);
    });
  });

  describe('isInviteForAccount', () => {
    it('a link works for anyone', () => {
      expect(isInviteForAccount(link(), 'kdokoli@example.cz')).toBe(true);
    });

    it('a personal invite only for an account on its address, ignoring case and spaces', () => {
      expect(isInviteForAccount(personal(), ' Eva@Example.CZ ')).toBe(true);
      expect(isInviteForAccount(personal(), 'adam@example.cz')).toBe(false);
      // its address gone (used, revoked, expired): nobody matches
      expect(
        isInviteForAccount(personal({ email: null }), 'eva@example.cz'),
      ).toBe(false);
    });
  });

  it('normalizes an address for storing and comparing', () => {
    expect(normalizeEmail('  Eva@Example.CZ ')).toBe('eva@example.cz');
  });

  describe('decideInviteJoin', () => {
    it('makes a newcomer an active member at once, without a request', () => {
      expect(decideInviteJoin(null)).toEqual({ kind: 'create' });
    });

    it('approves a waiting request', () => {
      expect(decideInviteJoin({ role: 'member', status: 'pending' })).toEqual({
        kind: 'approve',
      });
    });

    it('changes nothing for a member or an admin', () => {
      expect(decideInviteJoin({ role: 'member', status: 'active' })).toEqual({
        kind: 'unchanged',
      });
      expect(decideInviteJoin({ role: 'admin', status: 'active' })).toEqual({
        kind: 'unchanged',
      });
    });

    it('never lets a blocked user in (#63)', () => {
      expect(decideInviteJoin({ role: 'member', status: 'blocked' })).toEqual({
        kind: 'error',
        error: 'MEMBER_BLOCKED',
      });
    });
  });

  it('allows 30 e-mails per sender in 24 hours (QA-A024)', () => {
    expect(canSenderSendInviteEmail(SENDER_INVITE_EMAILS_PER_DAY - 1)).toBe(
      true,
    );
    expect(canSenderSendInviteEmail(SENDER_INVITE_EMAILS_PER_DAY)).toBe(false);
  });

  it('allows 20 e-mails per group in 24 hours', () => {
    expect(canSendGroupInviteEmail(GROUP_INVITE_EMAILS_PER_DAY - 1)).toBe(true);
    expect(canSendGroupInviteEmail(GROUP_INVITE_EMAILS_PER_DAY)).toBe(false);
    expect(groupInviteEmailsSince(now).toISOString()).toBe(
      '2026-12-04T12:00:00.000Z',
    );
  });
});
