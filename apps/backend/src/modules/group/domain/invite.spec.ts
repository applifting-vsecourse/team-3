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
  normalizeEmail,
  SENDER_INVITE_EMAILS_PER_DAY,
  type GroupInviteByCode,
} from './invite';

const now = new Date('2026-12-05T12:00:00Z');
const inAWeek = new Date('2026-12-12T12:00:00Z');

const invite = (patch: Partial<GroupInviteByCode> = {}): GroupInviteByCode => ({
  kind: 'link',
  id: 'l1',
  groupId: 'g1',
  groupStatus: 'active',
  expiresAt: inAWeek,
  usedAt: null,
  createdById: 'admin',
  ...patch,
});

describe('group invite (#352, #742)', () => {
  it('draws a 22-character base64url code from 16 bytes', () => {
    const code = groupInviteCodeOf(new Uint8Array(16).fill(255));
    expect(code).toHaveLength(22);
    expect(GROUP_INVITE_CODE_PATTERN.test(code)).toBe(true);
  });

  it('is valid for 7 days, until that very moment (PO 6. 12.)', () => {
    expect(groupInviteExpiresAt(now)).toEqual(inAWeek);
    expect(
      isGroupInviteExpired(
        { expiresAt: inAWeek },
        new Date(inAWeek.getTime() - 1),
      ),
    ).toBe(false);
    expect(isGroupInviteExpired({ expiresAt: inAWeek }, inAWeek)).toBe(true);
  });

  describe('isGroupInviteUsable', () => {
    it.each(['link', 'email'] as const)(
      'a %s leads to an active group once, until it expires',
      (kind) => {
        expect(isGroupInviteUsable(invite({ kind }), now)).toBe(true);
        expect(isGroupInviteUsable(invite({ kind, usedAt: now }), now)).toBe(
          false,
        );
        expect(isGroupInviteUsable(invite({ kind, expiresAt: now }), now)).toBe(
          false,
        );
      },
    );

    it('not into a group that is no longer active', () => {
      expect(
        isGroupInviteUsable(invite({ groupStatus: 'inactive' }), now),
      ).toBe(false);
      expect(isGroupInviteUsable(invite({ groupStatus: 'hidden' }), now)).toBe(
        false,
      );
    });

    it('no code leads nowhere', () => {
      expect(isGroupInviteUsable(null, now)).toBe(false);
    });
  });

  it('normalizes an address for comparing', () => {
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
