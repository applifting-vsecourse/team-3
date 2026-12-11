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
  usedAt: null,
  createdById: 'admin',
};
const byEmail: GroupInviteByCode = { ...link, id: 'i1', kind: 'email' };
const created = { id: 'l1', code: CODE, expiresAt: inAWeek };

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
  invites.countUnusedLinks.mockResolvedValue(0);
  invites.countEmailInvitesSince.mockResolvedValue(0);
  invites.create.mockResolvedValue(created);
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

describe('GroupInviteService (#352, #742)', () => {
  describe('the link to copy', () => {
    it('creates a one-time link valid 7 days, nothing to choose (PO 6. 12.)', async () => {
      const { service, invites } = setup();

      await expect(service.createLink('g1', 'admin', now)).resolves.toEqual({
        url: `https://hobbyhub.test/pozvanka-do-skupiny/${CODE}`,
        expiresAt: inAWeek,
      });
      expect(invites.create).toHaveBeenCalledWith(
        'g1',
        'link',
        expect.any(String),
        inAWeek,
        'admin',
        now,
      );
    });

    it('draws again when a code is taken', async () => {
      const { service, invites } = setup();
      invites.create.mockResolvedValueOnce(null).mockResolvedValueOnce(created);

      await service.createLink('g1', 'admin', now);

      expect(invites.create).toHaveBeenCalledTimes(2);
    });

    it('only an admin creates or sends an invite', async () => {
      const { service, groups, invites, email } = setup();
      groups.isActiveAdmin.mockResolvedValue(false);

      for (const call of [
        service.createLink('g1', 'member', now),
        service.sendByEmail('g1', 'member', 'a@b.cz', now),
      ]) {
        await expect(codeOf(call)).resolves.toMatchObject({ status: 403 });
      }
      expect(invites.create).not.toHaveBeenCalled();
      expect(email.sendEmail).not.toHaveBeenCalled();
    });

    it('stops at 50 unused links at once', async () => {
      const { service, invites } = setup();
      invites.countUnusedLinks.mockResolvedValue(50);

      await expect(
        codeOf(service.createLink('g1', 'admin', now)),
      ).resolves.toEqual({ status: 409, code: 'GROUP_INVITE_LINK_LIMIT' });
      expect(invites.countUnusedLinks).toHaveBeenCalledWith('g1', now);
      expect(invites.create).not.toHaveBeenCalled();
    });

    it('a deactivated group has no invites', async () => {
      const { service, groupsService } = setup();
      groupsService.getGroup.mockResolvedValue(group({ status: 'inactive' }));

      await expect(
        codeOf(service.createLink('g1', 'admin', now)),
      ).resolves.toEqual({ status: 409, code: 'GROUP_INACTIVE' });
    });
  });

  describe('the invitee', () => {
    it('looks up where a code leads and until when', async () => {
      const { service, invites } = setup();
      invites.findByCode.mockResolvedValue(byEmail);

      await expect(service.lookup(CODE, now)).resolves.toEqual({
        groupId: 'g1',
        expiresAt: inAWeek,
      });
    });

    it.each([
      ['a malformed code', 'nope', null],
      ['an unknown code', CODE, null],
      ['an expired link', CODE, { ...link, expiresAt: now }],
      ['a used link', CODE, { ...link, usedAt: now }],
      ['a used invite by e-mail', CODE, { ...byEmail, usedAt: now }],
      ['an expired invite by e-mail', CODE, { ...byEmail, expiresAt: now }],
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
      await expect(codeOf(service.accept(code, 'u1', now))).resolves.toEqual({
        status: 404,
        code: 'GROUP_INVITE_NOT_FOUND',
      });
    });

    it('a used or expired code of an active group says which group, so the next person may ask to join (#742)', async () => {
      const { service, invites, groups } = setup();
      const bodyOf = async (promise: Promise<unknown>) =>
        promise.then(
          () => undefined,
          (error: HttpException) => error.getResponse(),
        );

      invites.findByCode.mockResolvedValue({ ...link, usedAt: now });
      await expect(bodyOf(service.lookup(CODE, now))).resolves.toMatchObject({
        code: 'GROUP_INVITE_NOT_FOUND',
        groupId: 'g1',
      });
      groups.findMembership.mockResolvedValue(null);
      await expect(
        bodyOf(service.accept(CODE, 'u2', now)),
      ).resolves.toMatchObject({ groupId: 'g1' });

      invites.findByCode.mockResolvedValue({ ...link, expiresAt: now });
      await expect(bodyOf(service.lookup(CODE, now))).resolves.toMatchObject({
        groupId: 'g1',
      });

      // a deactivated group, or no such code: nothing to tell
      invites.findByCode.mockResolvedValue({
        ...link,
        usedAt: now,
        groupStatus: 'inactive',
      });
      await expect(
        bodyOf(service.lookup(CODE, now)),
      ).resolves.not.toHaveProperty('groupId');
      invites.findByCode.mockResolvedValue(null);
      await expect(
        bodyOf(service.lookup(CODE, now)),
      ).resolves.not.toHaveProperty('groupId');
    });

    it('a member who opens their used link again lands on the group, nobody else learns anything', async () => {
      const { service, invites, groups, notifications } = setup();
      invites.findByCode.mockResolvedValue({ ...link, usedAt: now });
      groups.findMembership.mockResolvedValueOnce({
        role: 'member',
        status: 'active',
      });

      await expect(service.accept(CODE, 'u1', now)).resolves.toEqual({
        groupId: 'g1',
        status: 'active',
      });
      expect(invites.join).not.toHaveBeenCalled();
      expect(notifications.notify).not.toHaveBeenCalled();

      groups.findMembership.mockResolvedValueOnce(null);
      await expect(codeOf(service.accept(CODE, 'u1', now))).resolves.toEqual({
        status: 404,
        code: 'GROUP_INVITE_NOT_FOUND',
      });
    });

    it('a former admin’s invite leads nowhere: its creator must still be an active admin', async () => {
      const { service, invites, groups } = setup();
      invites.findByCode.mockResolvedValue(link);
      groups.isActiveAdmin.mockResolvedValue(false);

      await expect(codeOf(service.lookup(CODE, now))).resolves.toEqual({
        status: 404,
        code: 'GROUP_INVITE_NOT_FOUND',
      });
      expect(groups.isActiveAdmin).toHaveBeenCalledWith('g1', 'admin');
    });

    it('an invite whose creator deleted the account leads nowhere', async () => {
      const { service, invites } = setup();
      invites.findByCode.mockResolvedValue({ ...link, createdById: null });

      await expect(codeOf(service.accept(CODE, 'u1', now))).resolves.toEqual({
        status: 404,
        code: 'GROUP_INVITE_NOT_FOUND',
      });
    });

    it('joins through the link at once and the admins hear of it', async () => {
      const { service, invites, groups, notifications } = setup();
      invites.findByCode.mockResolvedValue(link);
      groups.findMembership.mockResolvedValue(null);
      invites.join.mockResolvedValue('joined');

      await expect(service.accept(CODE, 'u1', now)).resolves.toEqual({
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

      await service.accept(CODE, 'u1', now);

      expect(invites.join).toHaveBeenCalledWith(link, 'u1', 'approve', now);
    });

    it('a member stays a member: the invite not used up, nobody told', async () => {
      const { service, invites, groups, notifications } = setup();
      invites.findByCode.mockResolvedValue(link);
      groups.findMembership.mockResolvedValue({
        role: 'member',
        status: 'active',
      });

      await expect(service.accept(CODE, 'u1', now)).resolves.toEqual({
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

      await expect(codeOf(service.accept(CODE, 'u1', now))).resolves.toEqual({
        status: 403,
        code: 'MEMBER_BLOCKED',
      });
      expect(invites.join).not.toHaveBeenCalled();
    });

    it('someone else used it meanwhile: 404, nobody told', async () => {
      const { service, invites, groups, notifications } = setup();
      invites.findByCode.mockResolvedValue(link);
      groups.findMembership.mockResolvedValue(null);
      invites.join.mockResolvedValue('used-up');

      await expect(codeOf(service.accept(CODE, 'u1', now))).resolves.toEqual({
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

      await expect(codeOf(service.accept(CODE, 'u1', now))).resolves.toEqual({
        status: 403,
        code: 'MEMBER_BLOCKED',
      });
    });

    it('an invite by e-mail works for any account: it isn’t tied to the address (PO 6. 12.)', async () => {
      const { service, invites, groups } = setup();
      invites.findByCode.mockResolvedValue(byEmail);
      groups.findMembership.mockResolvedValue(null);
      invites.join.mockResolvedValue('joined');

      await service.accept(CODE, 'u2', now);

      expect(invites.join).toHaveBeenCalledWith(byEmail, 'u2', 'create', now);
    });
  });

  describe('invites by e-mail', () => {
    it('sends a one-time link valid 7 days to the address as typed but in lower case, and keeps no address', async () => {
      const { service, invites, email } = setup();

      await expect(
        service.sendByEmail('g1', 'admin', ' Kamarad@Example.cz', now),
      ).resolves.toEqual({ expiresAt: inAWeek });
      expect(invites.create).toHaveBeenCalledWith(
        'g1',
        'email',
        expect.any(String),
        inAWeek,
        'admin',
        now,
      );
      expect(email.sendEmail).toHaveBeenCalledWith(
        'kamarad@example.cz',
        'Jana N. tě zve do skupiny Volejbal Letná',
        expect.stringContaining(
          `https://hobbyhub.test/pozvanka-do-skupiny/${CODE}`,
        ),
      );
      expect(JSON.stringify(invites.create.mock.calls)).not.toContain(
        'kamarad',
      );
    });

    it('stops at 20 a day per group', async () => {
      const { service, invites, email } = setup();
      invites.countEmailInvitesSince.mockResolvedValue(20);

      await expect(
        codeOf(service.sendByEmail('g1', 'admin', 'a@b.cz', now)),
      ).resolves.toEqual({ status: 429, code: 'GROUP_INVITE_EMAIL_LIMIT' });
      expect(invites.create).not.toHaveBeenCalled();
      expect(email.sendEmail).not.toHaveBeenCalled();
    });

    it('stops at 30 a day per sender over all their groups (QA-A024)', async () => {
      const { service, invites, email } = setup();
      invites.countSenderEmailInvitesSince.mockResolvedValue(30);

      await expect(
        codeOf(service.sendByEmail('g1', 'admin', 'a@b.cz', now)),
      ).resolves.toEqual({ status: 429, code: 'GROUP_INVITE_EMAIL_LIMIT' });
      expect(invites.countSenderEmailInvitesSince).toHaveBeenCalledWith(
        'admin',
        new Date(now.getTime() - 24 * 3_600_000),
      );
      expect(invites.create).not.toHaveBeenCalled();
      expect(email.sendEmail).not.toHaveBeenCalled();
    });

    it.each([
      ['blocked', 'GROUP_INVITE_BLOCKED'],
      ['active', 'GROUP_INVITE_ALREADY_MEMBER'],
    ] as const)(
      'an account %s in the group gets no e-mail, 409 %s (QA-A096)',
      async (status, code) => {
        const { service, invites, email } = setup();
        invites.membershipOfEmail.mockResolvedValue(status);

        await expect(
          codeOf(service.sendByEmail('g1', 'admin', ' Petr@B.cz', now)),
        ).resolves.toEqual({ status: 409, code });
        expect(invites.membershipOfEmail).toHaveBeenCalledWith(
          'g1',
          'petr@b.cz',
        );
        expect(invites.create).not.toHaveBeenCalled();
        expect(email.sendEmail).not.toHaveBeenCalled();
      },
    );

    it('a waiting request is no reason to refuse: the invite approves it', async () => {
      const { service, invites, email } = setup();
      invites.membershipOfEmail.mockResolvedValue('pending');

      await service.sendByEmail('g1', 'admin', 'a@b.cz', now);

      expect(email.sendEmail).toHaveBeenCalled();
    });

    it('a failed send is 502, the unsent invite goes, and the address never logged', async () => {
      const { service, invites, email } = setup();
      email.sendEmail.mockRejectedValue(new Error('smtp said a@b.cz'));
      const warn = jest
        .spyOn(service['logger'], 'warn')
        .mockImplementation(() => undefined);

      await expect(
        codeOf(service.sendByEmail('g1', 'admin', 'a@b.cz', now)),
      ).resolves.toEqual({ status: 502, code: 'GROUP_INVITE_EMAIL_FAILED' });
      expect(invites.delete).toHaveBeenCalledWith('g1', 'l1');
      expect(warn.mock.calls[0]![0]).not.toContain('a@b.cz');
    });
  });
});
