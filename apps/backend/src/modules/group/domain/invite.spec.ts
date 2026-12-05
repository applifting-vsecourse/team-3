import {
  canSendGroupInviteEmail,
  decideInviteJoin,
  GROUP_INVITE_CODE_PATTERN,
  GROUP_INVITE_EMAILS_PER_DAY,
  groupInviteCodeOf,
  groupInviteEmailsSince,
  groupInviteExpiresAt,
  isGroupInviteExpired,
  isGroupInviteUsable,
} from './invite';

const now = new Date('2026-12-05T12:00:00Z');

describe('group invite (#352)', () => {
  it('draws a 22-character base64url code from 16 bytes', () => {
    const code = groupInviteCodeOf(new Uint8Array(16).fill(255));
    expect(code).toHaveLength(22);
    expect(GROUP_INVITE_CODE_PATTERN.test(code)).toBe(true);
  });

  it('is valid for 14 days', () => {
    const expiresAt = groupInviteExpiresAt(now);
    expect(expiresAt.toISOString()).toBe('2026-12-19T12:00:00.000Z');
    expect(
      isGroupInviteExpired({ expiresAt }, new Date('2026-12-19T11:59:59Z')),
    ).toBe(false);
    expect(isGroupInviteExpired({ expiresAt }, expiresAt)).toBe(true);
  });

  describe('isGroupInviteUsable', () => {
    const expiresAt = groupInviteExpiresAt(now);

    it('leads to an active group until it expires', () => {
      expect(
        isGroupInviteUsable({ expiresAt, groupStatus: 'active' }, now),
      ).toBe(true);
    });

    it('a missing, expired or deactivated group’s link leads nowhere', () => {
      expect(isGroupInviteUsable(null, now)).toBe(false);
      expect(
        isGroupInviteUsable({ expiresAt: now, groupStatus: 'active' }, now),
      ).toBe(false);
      expect(
        isGroupInviteUsable({ expiresAt, groupStatus: 'inactive' }, now),
      ).toBe(false);
    });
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

  it('allows 20 e-mails per group in 24 hours', () => {
    expect(canSendGroupInviteEmail(GROUP_INVITE_EMAILS_PER_DAY - 1)).toBe(true);
    expect(canSendGroupInviteEmail(GROUP_INVITE_EMAILS_PER_DAY)).toBe(false);
    expect(groupInviteEmailsSince(now).toISOString()).toBe(
      '2026-12-04T12:00:00.000Z',
    );
  });
});
