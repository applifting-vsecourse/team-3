import type { EmailService } from '@/core/email/interfaces/email-service.interface';
import type { GroupDetail } from '@/modules/group/domain/group';
import type { GroupInviteByCode } from '@/modules/group/domain/invite';
import { GroupInviteRepository } from '@/modules/group/repositories/group-invite.repository';
import { GroupRepository } from '@/modules/group/repositories/group.repository';
import { GroupsService } from '@/modules/group/services/groups.service';
import { NotificationService } from '@/modules/notification/services/notification.service';
import type { Config } from '@/shared/config/config.service';
import { HttpException } from '@nestjs/common';
import { mockDeep, type DeepMockProxy } from 'jest-mock-extended';
import { GroupInviteService } from './group-invite.service';

// react-email's render needs react-dom loaded dynamically, which jest can't;
// the „html“ here is the props as JSON, as in the notification tests
jest.mock('@/core/email/render', () => ({
  renderEmail: jest.fn(async (_component: unknown, props: unknown) =>
    JSON.stringify(props),
  ),
}));

const now = new Date('2026-12-05T12:00:00.000Z');
const CODE = 'q3Zr1hXkE0bLw9yT2vNcAa';
const inAWeek = new Date('2026-12-12T12:00:00.000Z');
const inTwoWeeks = new Date('2026-12-19T12:00:00.000Z');
const eva = { id: 'u1', email: 'eva@example.cz' };

const group = (patch: Partial<GroupDetail> = {}): GroupDetail => ({
  id: 'g1',
  name: 'Volejbal Letná',
  type: 'closed',
  status: 'active',
  description: null,
  activity: {
    id: 'a1',
    slug: 'volejbal',
    name: 'Volejbal',
    category: { id: 'c1', slug: 'mic', name: 'Míčové', icon: 'ball' },
  },
  locality: { id: 'l1', slug: 'praha-7', name: 'Praha 7' },
  memberCount: 3,
  imageKey: null,
  admins: [{ id: 'admin', nickname: 'Jana N.', name: 'Jana Nováková' }],
  viewerMembership: null,
  recruitingPaused: false,
  ...patch,
});

const link: GroupInviteByCode = {
  kind: 'link',
  id: 'l1',
  groupId: 'g1',
  groupStatus: 'active',
  expiresAt: inAWeek,
  useCount: 0,
  maxUses: 10,
  createdById: 'admin',
};
const personal: GroupInviteByCode = {
  kind: 'email',
  id: 'i1',
  groupId: 'g1',
  groupStatus: 'active',
  expiresAt: inTwoWeeks,
  email: 'eva@example.cz',
  usedAt: null,
  revokedAt: null,
};

const setup = (): {
  service: GroupInviteService;
  invites: DeepMockProxy<GroupInviteRepository>;
  groups: DeepMockProxy<GroupRepository>;
  groupsService: DeepMockProxy<GroupsService>;
  email: DeepMockProxy<EmailService>;
  notifications: DeepMockProxy<NotificationService>;
} => {
  const invites = mockDeep<GroupInviteRepository>();
  const groups = mockDeep<GroupRepository>();
  const groupsService = mockDeep<GroupsService>();
  const email = mockDeep<EmailService>();
  const notifications = mockDeep<NotificationService>();
  // nothing sent by this admin yet today (QA-A024)
  invites.countSenderEmailInvitesSince.mockResolvedValue(0);
  const config = { frontendUrl: 'https://hobbyhub.test' } as Config;
  const service = new GroupInviteService(
    invites,
    groups,
    groupsService,
    config,
    email,
    notifications,
  );
  service.random = (): Uint8Array => new Uint8Array(16).fill(7);
  groupsService.getGroup.mockResolvedValue(group());
  groups.isActiveAdmin.mockResolvedValue(true);
  invites.findActiveLinks.mockResolvedValue([]);
  return { service, invites, groups, groupsService, email, notifications };
};

const codeOf = async (promise: Promise<unknown>): Promise<unknown> => {
  try {
    await promise;
  } catch (error) {
    if (error instanceof HttpException) {
      const body = error.getResponse();
      return {
        status: error.getStatus(),
        code: typeof body === 'object' ? (body as { code?: string }).code : '',
      };
    }
    throw error;
  }
  throw new Error('expected a refusal');
};

describe('GroupInviteService (#352)', () => {
  describe('the shared links', () => {
    const stored = {
      id: 'l1',
      code: CODE,
      expiresAt: inAWeek,
      maxUses: 5,
      useCount: 0,
      createdBy: { id: 'admin', nickname: 'Jana N.' },
    };

    it('creates one more link for the hours and people the admin typed', async () => {
      const { service, invites } = setup();
      invites.createLink.mockResolvedValue(stored);

      const link = await service.createLink(
        'g1',
        'admin',
        { validHours: 7 * 24, maxUses: 5 },
        now,
      );

      expect(link).toEqual({
        ...stored,
        url: `https://hobbyhub.test/pozvanka-do-skupiny/${CODE}`,
      });
      expect(invites.createLink).toHaveBeenCalledWith(
        'g1',
        expect.any(String),
        inAWeek,
        5,
        'admin',
        now,
      );
    });

    it('a link of two hours expires in two hours', async () => {
      const { service, invites } = setup();
      invites.createLink.mockResolvedValue(stored);

      await service.createLink(
        'g1',
        'admin',
        { validHours: 2, maxUses: 1 },
        now,
      );

      expect(invites.createLink.mock.calls[0]![2]).toEqual(
        new Date('2026-12-05T14:00:00.000Z'),
      );
    });

    it('draws again when a code is taken', async () => {
      const { service, invites } = setup();
      invites.createLink
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(stored);

      await service.createLink(
        'g1',
        'admin',
        { validHours: 1, maxUses: 1 },
        now,
      );

      expect(invites.createLink).toHaveBeenCalledTimes(2);
    });

    it('lists the links that still work, each with its address', async () => {
      const { service, invites } = setup();
      invites.findActiveLinks.mockResolvedValue([stored]);

      await expect(service.listLinks('g1', 'admin', now)).resolves.toEqual([
        { ...stored, url: `https://hobbyhub.test/pozvanka-do-skupiny/${CODE}` },
      ]);
    });

    it('any admin revokes any link of the group; 404 when it is gone', async () => {
      const { service, invites } = setup();
      invites.revokeLink.mockResolvedValueOnce(true);
      await service.revokeLink('g1', 'admin', 'l1');
      expect(invites.revokeLink).toHaveBeenCalledWith('g1', 'l1');

      invites.revokeLink.mockResolvedValueOnce(false);
      await expect(
        codeOf(service.revokeLink('g1', 'admin', 'l1')),
      ).resolves.toEqual({
        status: 404,
        code: 'GROUP_INVITE_NOT_FOUND',
      });
    });

    it('only an admin manages the links and the personal invites', async () => {
      const { service, groups, invites, email } = setup();
      groups.isActiveAdmin.mockResolvedValue(false);

      for (const call of [
        service.listLinks('g1', 'member', now),
        service.createLink(
          'g1',
          'member',
          { validHours: 24, maxUses: 10 },
          now,
        ),
        service.revokeLink('g1', 'member', 'l1'),
        service.listEmailInvites('g1', 'member', now),
        service.sendByEmail('g1', 'member', 'a@b.cz', now),
        service.revokeEmailInvite('g1', 'member', 'i1', now),
      ]) {
        await expect(codeOf(call)).resolves.toMatchObject({ status: 403 });
      }
      expect(invites.createLink).not.toHaveBeenCalled();
      expect(invites.revokeLink).not.toHaveBeenCalled();
      expect(email.sendEmail).not.toHaveBeenCalled();
    });

    it('stops at 20 links working at once', async () => {
      const { service, invites } = setup();
      invites.findActiveLinks.mockResolvedValue(
        Array.from({ length: 20 }, () => stored),
      );

      await expect(
        codeOf(
          service.createLink(
            'g1',
            'admin',
            { validHours: 24, maxUses: 10 },
            now,
          ),
        ),
      ).resolves.toEqual({ status: 409, code: 'GROUP_INVITE_LINK_LIMIT' });
      expect(invites.createLink).not.toHaveBeenCalled();
    });

    it('a deactivated group has no invites to manage', async () => {
      const { service, groupsService } = setup();
      groupsService.getGroup.mockResolvedValue(group({ status: 'inactive' }));

      await expect(
        codeOf(
          service.createLink(
            'g1',
            'admin',
            { validHours: 24, maxUses: 10 },
            now,
          ),
        ),
      ).resolves.toEqual({ status: 409, code: 'GROUP_INACTIVE' });
    });
  });

  describe('the invitee', () => {
    it('looks up where a code leads and which kind it is, never the address', async () => {
      const { service, invites } = setup();
      invites.findByCode.mockResolvedValue(personal);

      await expect(service.lookup(CODE, now)).resolves.toEqual({
        groupId: 'g1',
        expiresAt: inTwoWeeks,
        kind: 'email',
      });
    });

    it.each([
      ['a malformed code', 'nope', null],
      ['an unknown code', CODE, null],
      ['an expired link', CODE, { ...link, expiresAt: now }],
      ['a used-up link', CODE, { ...link, useCount: 10 }],
      ['a used personal invite', CODE, { ...personal, usedAt: now }],
      ['a revoked personal invite', CODE, { ...personal, revokedAt: now }],
      [
        'a deactivated group',
        CODE,
        { ...link, groupStatus: 'inactive' as const },
      ],
    ])('%s is one 404', async (_, code, found) => {
      const { service, invites } = setup();
      invites.findByCode.mockResolvedValue(found as GroupInviteByCode | null);

      await expect(codeOf(service.lookup(code, now))).resolves.toEqual({
        status: 404,
        code: 'GROUP_INVITE_NOT_FOUND',
      });
      await expect(codeOf(service.accept(code, eva, now))).resolves.toEqual({
        status: 404,
        code: 'GROUP_INVITE_NOT_FOUND',
      });
    });

    it('a member who opens their used-up link again lands on the group, nobody else learns anything', async () => {
      const { service, invites, groups, notifications } = setup();
      invites.findByCode.mockResolvedValue({ ...link, useCount: 10 });
      groups.findMembership.mockResolvedValueOnce({
        role: 'member',
        status: 'active',
      });

      await expect(service.accept(CODE, eva, now)).resolves.toEqual({
        groupId: 'g1',
        status: 'active',
      });
      expect(invites.join).not.toHaveBeenCalled();
      expect(notifications.notify).not.toHaveBeenCalled();

      groups.findMembership.mockResolvedValueOnce(null);
      await expect(codeOf(service.accept(CODE, eva, now))).resolves.toEqual({
        status: 404,
        code: 'GROUP_INVITE_NOT_FOUND',
      });
    });

    it('a former admin’s link leads nowhere: its creator must still be an active admin', async () => {
      const { service, invites, groups } = setup();
      invites.findByCode.mockResolvedValue(link);
      groups.isActiveAdmin.mockResolvedValue(false);

      await expect(codeOf(service.lookup(CODE, now))).resolves.toEqual({
        status: 404,
        code: 'GROUP_INVITE_NOT_FOUND',
      });
      expect(groups.isActiveAdmin).toHaveBeenCalledWith('g1', 'admin');
    });

    it('a link whose creator deleted the account leads nowhere', async () => {
      const { service, invites } = setup();
      invites.findByCode.mockResolvedValue({ ...link, createdById: null });

      await expect(codeOf(service.accept(CODE, eva, now))).resolves.toEqual({
        status: 404,
        code: 'GROUP_INVITE_NOT_FOUND',
      });
    });

    it('joins through the link at once and the admins hear of it', async () => {
      const { service, invites, groups, notifications } = setup();
      invites.findByCode.mockResolvedValue(link);
      groups.findMembership.mockResolvedValue(null);
      invites.join.mockResolvedValue('joined');

      await expect(service.accept(CODE, eva, now)).resolves.toEqual({
        groupId: 'g1',
        status: 'active',
      });
      expect(invites.join).toHaveBeenCalledWith(link, 'u1', 'create', now);
      expect(notifications.notify).toHaveBeenCalledWith({
        type: 'group-invite-joined',
        groupId: 'g1',
        userId: 'u1',
      });
    });

    it('a waiting request is approved by the invite', async () => {
      const { service, invites, groups } = setup();
      invites.findByCode.mockResolvedValue(link);
      groups.findMembership.mockResolvedValue({
        role: 'member',
        status: 'pending',
      });
      invites.join.mockResolvedValue('joined');

      await service.accept(CODE, eva, now);

      expect(invites.join).toHaveBeenCalledWith(link, 'u1', 'approve', now);
    });

    it('a member stays a member: no place used up, nobody told', async () => {
      const { service, invites, groups, notifications } = setup();
      invites.findByCode.mockResolvedValue(link);
      groups.findMembership.mockResolvedValue({
        role: 'member',
        status: 'active',
      });

      await expect(service.accept(CODE, eva, now)).resolves.toEqual({
        groupId: 'g1',
        status: 'active',
      });
      expect(invites.join).not.toHaveBeenCalled();
      expect(notifications.notify).not.toHaveBeenCalled();
    });

    it('a blocked user doesn’t get in (#63)', async () => {
      const { service, invites, groups } = setup();
      invites.findByCode.mockResolvedValue(link);
      groups.findMembership.mockResolvedValue({
        role: 'member',
        status: 'blocked',
      });

      await expect(codeOf(service.accept(CODE, eva, now))).resolves.toEqual({
        status: 403,
        code: 'MEMBER_BLOCKED',
      });
      expect(invites.join).not.toHaveBeenCalled();
    });

    it('the link’s last place went meanwhile: 404, nobody told', async () => {
      const { service, invites, groups, notifications } = setup();
      invites.findByCode.mockResolvedValue({ ...link, useCount: 9 });
      groups.findMembership.mockResolvedValue(null);
      invites.join.mockResolvedValue('used-up');

      await expect(codeOf(service.accept(CODE, eva, now))).resolves.toEqual({
        status: 404,
        code: 'GROUP_INVITE_NOT_FOUND',
      });
      expect(notifications.notify).not.toHaveBeenCalled();
    });

    it('decides again when a block came between the read and the write', async () => {
      const { service, invites, groups } = setup();
      invites.findByCode.mockResolvedValue(link);
      groups.findMembership
        .mockResolvedValueOnce({ role: 'member', status: 'pending' })
        .mockResolvedValueOnce({ role: 'member', status: 'blocked' });
      invites.join.mockResolvedValue('changed');

      await expect(codeOf(service.accept(CODE, eva, now))).resolves.toEqual({
        status: 403,
        code: 'MEMBER_BLOCKED',
      });
    });

    it('a personal invite works for an account on its address', async () => {
      const { service, invites, groups } = setup();
      invites.findByCode.mockResolvedValue(personal);
      groups.findMembership.mockResolvedValue(null);
      invites.join.mockResolvedValue('joined');

      await service.accept(CODE, { id: 'u1', email: 'Eva@Example.cz' }, now);

      expect(invites.join).toHaveBeenCalledWith(personal, 'u1', 'create', now);
    });

    it('a forwarded personal invite lets nobody else in', async () => {
      const { service, invites } = setup();
      invites.findByCode.mockResolvedValue(personal);

      await expect(
        codeOf(
          service.accept(CODE, { id: 'u2', email: 'adam@example.cz' }, now),
        ),
      ).resolves.toEqual({ status: 403, code: 'GROUP_INVITE_OTHER_EMAIL' });
      expect(invites.join).not.toHaveBeenCalled();
    });
  });

  describe('personal invites by e-mail', () => {
    it('sends its own link, valid 14 days, to the address as typed but in lower case', async () => {
      const { service, invites, email } = setup();
      invites.countEmailInvitesSince.mockResolvedValue(0);
      invites.createEmailInvite.mockResolvedValue({
        id: 'i1',
        email: 'kamarad@example.cz',
        expiresAt: inTwoWeeks,
      });

      await expect(
        service.sendByEmail('g1', 'admin', ' Kamarad@Example.cz', now),
      ).resolves.toEqual({
        id: 'i1',
        email: 'kamarad@example.cz',
        expiresAt: inTwoWeeks,
      });
      const code = invites.createEmailInvite.mock.calls[0]![1];
      expect(invites.createEmailInvite).toHaveBeenCalledWith(
        'g1',
        code,
        'kamarad@example.cz',
        inTwoWeeks,
        now,
        'admin',
      );
      expect(email.sendEmail).toHaveBeenCalledWith(
        'kamarad@example.cz',
        'Jana N. tě zve do skupiny Volejbal Letná',
        expect.stringContaining(
          `https://hobbyhub.test/pozvanka-do-skupiny/${code}`,
        ),
      );
      // sent: only now the earlier invite to the address stops
      expect(invites.revokeEarlierEmailInvites).toHaveBeenCalledWith(
        'g1',
        'kamarad@example.cz',
        'i1',
        now,
      );
    });

    it('needs no shared link', async () => {
      const { service, invites, email } = setup();
      invites.countEmailInvitesSince.mockResolvedValue(0);
      invites.createEmailInvite.mockResolvedValue({
        id: 'i1',
        email: 'a@b.cz',
        expiresAt: inTwoWeeks,
      });

      await service.sendByEmail('g1', 'admin', 'a@b.cz', now);

      expect(email.sendEmail).toHaveBeenCalled();
    });

    it('stops at 20 a day per group', async () => {
      const { service, invites, email } = setup();
      invites.countEmailInvitesSince.mockResolvedValue(20);

      await expect(
        codeOf(service.sendByEmail('g1', 'admin', 'a@b.cz', now)),
      ).resolves.toEqual({ status: 429, code: 'GROUP_INVITE_EMAIL_LIMIT' });
      expect(invites.createEmailInvite).not.toHaveBeenCalled();
      expect(email.sendEmail).not.toHaveBeenCalled();
    });

    it('stops at 30 a day per sender over all their groups (QA-A024)', async () => {
      const { service, invites, email } = setup();
      invites.countEmailInvitesSince.mockResolvedValue(0);
      invites.countSenderEmailInvitesSince.mockResolvedValue(30);

      await expect(
        codeOf(service.sendByEmail('g1', 'admin', 'a@b.cz', now)),
      ).resolves.toEqual({ status: 429, code: 'GROUP_INVITE_EMAIL_LIMIT' });
      expect(invites.countSenderEmailInvitesSince).toHaveBeenCalledWith(
        'admin',
        new Date(now.getTime() - 24 * 3_600_000),
      );
      expect(invites.createEmailInvite).not.toHaveBeenCalled();
      expect(email.sendEmail).not.toHaveBeenCalled();
    });

    it.each([
      ['blocked', 'GROUP_INVITE_BLOCKED'],
      ['active', 'GROUP_INVITE_ALREADY_MEMBER'],
    ] as const)(
      'an account %s in the group gets no e-mail, 409 %s (QA-A096)',
      async (status, code) => {
        const { service, invites, email } = setup();
        invites.countEmailInvitesSince.mockResolvedValue(0);
        invites.membershipOfEmail.mockResolvedValue(status);

        await expect(
          codeOf(service.sendByEmail('g1', 'admin', ' Petr@B.cz', now)),
        ).resolves.toEqual({ status: 409, code });
        expect(invites.membershipOfEmail).toHaveBeenCalledWith(
          'g1',
          'petr@b.cz',
        );
        expect(invites.createEmailInvite).not.toHaveBeenCalled();
        expect(email.sendEmail).not.toHaveBeenCalled();
      },
    );

    it('a waiting request is no reason to refuse: the invite approves it', async () => {
      const { service, invites, email } = setup();
      invites.countEmailInvitesSince.mockResolvedValue(0);
      invites.membershipOfEmail.mockResolvedValue('pending');
      invites.createEmailInvite.mockResolvedValue({
        id: 'i1',
        email: 'a@b.cz',
        expiresAt: inTwoWeeks,
      });

      await service.sendByEmail('g1', 'admin', 'a@b.cz', now);

      expect(email.sendEmail).toHaveBeenCalled();
    });

    it('a failed send is 502, the unsent invite is revoked, and the address never logged', async () => {
      const { service, invites, email } = setup();
      invites.countEmailInvitesSince.mockResolvedValue(0);
      invites.createEmailInvite.mockResolvedValue({
        id: 'i1',
        email: 'a@b.cz',
        expiresAt: inTwoWeeks,
      });
      email.sendEmail.mockRejectedValue(new Error('smtp said a@b.cz'));
      const warn = jest
        .spyOn(service['logger'], 'warn')
        .mockImplementation(() => undefined);

      await expect(
        codeOf(service.sendByEmail('g1', 'admin', 'a@b.cz', now)),
      ).resolves.toEqual({ status: 502, code: 'GROUP_INVITE_EMAIL_FAILED' });
      expect(invites.revokeEmailInvite).toHaveBeenCalledWith('g1', 'i1', now);
      // the earlier invite to this address keeps working (review #631)
      expect(invites.revokeEarlierEmailInvites).not.toHaveBeenCalled();
      expect(warn.mock.calls[0]![0]).not.toContain('a@b.cz');
    });

    it('revokes a waiting invite, 404 when it waits no more', async () => {
      const { service, invites } = setup();
      invites.revokeEmailInvite.mockResolvedValueOnce(true);
      await service.revokeEmailInvite('g1', 'admin', 'i1', now);

      invites.revokeEmailInvite.mockResolvedValueOnce(false);
      await expect(
        codeOf(service.revokeEmailInvite('g1', 'admin', 'i1', now)),
      ).resolves.toEqual({ status: 404, code: 'GROUP_INVITE_NOT_FOUND' });
    });
  });

  it('forgets the addresses of expired invites every hour; a failure is only logged', async () => {
    const { service, invites } = setup();
    invites.forgetExpiredEmails.mockResolvedValueOnce(2);
    await service.forgetExpiredEmails(now);
    expect(invites.forgetExpiredEmails).toHaveBeenCalledWith(now);

    invites.forgetExpiredEmails.mockRejectedValueOnce(new Error('db down'));
    const warn = jest
      .spyOn(service['logger'], 'warn')
      .mockImplementation(() => undefined);
    await expect(service.forgetExpiredEmails(now)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
  });
});
