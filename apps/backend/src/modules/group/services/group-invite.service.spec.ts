import type { EmailService } from '@/core/email/interfaces/email-service.interface';
import type { GroupDetail } from '@/modules/group/domain/group';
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
const inTwoWeeks = new Date('2026-12-19T12:00:00.000Z');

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
  ...patch,
});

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
  describe('the admins’ link', () => {
    it('creates a link valid for 14 days at the configured frontend', async () => {
      const { service, invites } = setup();
      invites.replace.mockResolvedValue(true);

      const invite = await service.create('g1', 'admin', now);

      expect(invite.url).toBe(
        `https://hobbyhub.test/pozvanka-do-skupiny/${invite.code}`,
      );
      expect(invite.expiresAt).toEqual(inTwoWeeks);
      expect(invite.isExpired).toBe(false);
      expect(invites.replace).toHaveBeenCalledWith(
        'g1',
        invite.code,
        inTwoWeeks,
      );
    });

    it('draws again when a code is taken', async () => {
      const { service, invites } = setup();
      invites.replace.mockResolvedValueOnce(false).mockResolvedValueOnce(true);

      await service.create('g1', 'admin', now);

      expect(invites.replace).toHaveBeenCalledTimes(2);
    });

    it('says when the current link expired', async () => {
      const { service, invites } = setup();
      invites.findByGroup.mockResolvedValue({ code: CODE, expiresAt: now });

      await expect(service.get('g1', 'admin', now)).resolves.toMatchObject({
        code: CODE,
        isExpired: true,
      });
    });

    it('only an admin sees, creates or revokes the link', async () => {
      const { service, groups, invites } = setup();
      groups.isActiveAdmin.mockResolvedValue(false);

      await expect(codeOf(service.get('g1', 'member', now))).resolves.toEqual({
        status: 403,
        code: undefined,
      });
      await expect(
        codeOf(service.create('g1', 'member', now)),
      ).resolves.toMatchObject({ status: 403 });
      await expect(
        codeOf(service.revoke('g1', 'member')),
      ).resolves.toMatchObject({ status: 403 });
      expect(invites.replace).not.toHaveBeenCalled();
      expect(invites.revoke).not.toHaveBeenCalled();
    });

    it('a deactivated group has no link to manage', async () => {
      const { service, groupsService } = setup();
      groupsService.getGroup.mockResolvedValue(group({ status: 'inactive' }));

      await expect(codeOf(service.create('g1', 'admin', now))).resolves.toEqual(
        { status: 409, code: 'GROUP_INACTIVE' },
      );
    });

    it('revokes the link', async () => {
      const { service, invites } = setup();

      await service.revoke('g1', 'admin');

      expect(invites.revoke).toHaveBeenCalledWith('g1');
    });
  });

  describe('the invitee', () => {
    const usable = {
      groupId: 'g1',
      expiresAt: inTwoWeeks,
      groupStatus: 'active' as const,
    };

    it('looks up where a code leads', async () => {
      const { service, invites } = setup();
      invites.findByCode.mockResolvedValue(usable);

      await expect(service.lookup(CODE, now)).resolves.toEqual({
        groupId: 'g1',
        expiresAt: inTwoWeeks,
      });
    });

    it.each([
      ['a malformed code', 'nope', null],
      ['an unknown code', CODE, null],
      ['an expired code', CODE, { ...usable, expiresAt: now }],
      [
        'a deactivated group',
        CODE,
        { ...usable, groupStatus: 'inactive' as const },
      ],
    ])('%s is one 404', async (_, code, found) => {
      const { service, invites } = setup();
      invites.findByCode.mockResolvedValue(found);

      await expect(codeOf(service.lookup(code, now))).resolves.toEqual({
        status: 404,
        code: 'GROUP_INVITE_NOT_FOUND',
      });
      await expect(codeOf(service.accept(code, 'u1', now))).resolves.toEqual({
        status: 404,
        code: 'GROUP_INVITE_NOT_FOUND',
      });
    });

    it('makes a newcomer an active member of a closed group at once', async () => {
      const { service, invites, groups, notifications } = setup();
      invites.findByCode.mockResolvedValue(usable);
      groups.findMembership.mockResolvedValue(null);
      groups.createMembership.mockResolvedValue(true);

      await expect(service.accept(CODE, 'u1', now)).resolves.toEqual({
        groupId: 'g1',
        status: 'active',
      });
      expect(groups.createMembership).toHaveBeenCalledWith(
        'g1',
        'u1',
        'active',
      );
      expect(notifications.notify).toHaveBeenCalledWith({
        type: 'group-invite-joined',
        groupId: 'g1',
        userId: 'u1',
      });
    });

    it('approves a waiting request', async () => {
      const { service, invites, groups } = setup();
      invites.findByCode.mockResolvedValue(usable);
      groups.findMembership.mockResolvedValue({
        role: 'member',
        status: 'pending',
      });
      groups.approveRequest.mockResolvedValue(true);

      await service.accept(CODE, 'u1', now);

      expect(groups.approveRequest).toHaveBeenCalledWith('g1', 'u1');
      expect(groups.createMembership).not.toHaveBeenCalled();
    });

    it('a member stays a member, nothing is written', async () => {
      const { service, invites, groups, notifications } = setup();
      invites.findByCode.mockResolvedValue(usable);
      groups.findMembership.mockResolvedValue({
        role: 'member',
        status: 'active',
      });

      await expect(service.accept(CODE, 'u1', now)).resolves.toEqual({
        groupId: 'g1',
        status: 'active',
      });
      expect(groups.createMembership).not.toHaveBeenCalled();
      expect(notifications.notify).not.toHaveBeenCalled();
    });

    it('a blocked user doesn’t get in through the link (#63)', async () => {
      const { service, invites, groups } = setup();
      invites.findByCode.mockResolvedValue(usable);
      groups.findMembership.mockResolvedValue({
        role: 'member',
        status: 'blocked',
      });

      await expect(codeOf(service.accept(CODE, 'u1', now))).resolves.toEqual({
        status: 403,
        code: 'MEMBER_BLOCKED',
      });
      expect(groups.createMembership).not.toHaveBeenCalled();
      expect(groups.approveRequest).not.toHaveBeenCalled();
    });

    it('decides again when a block came between the read and the write', async () => {
      const { service, invites, groups } = setup();
      invites.findByCode.mockResolvedValue(usable);
      groups.findMembership
        .mockResolvedValueOnce({ role: 'member', status: 'pending' })
        .mockResolvedValueOnce({ role: 'member', status: 'blocked' });
      groups.approveRequest.mockResolvedValue(false);

      await expect(codeOf(service.accept(CODE, 'u1', now))).resolves.toEqual({
        status: 403,
        code: 'MEMBER_BLOCKED',
      });
    });
  });

  describe('by e-mail', () => {
    it('sends the current link with the admin’s nickname and logs it for the limit', async () => {
      const { service, invites, email } = setup();
      invites.findByGroup.mockResolvedValue({
        code: CODE,
        expiresAt: inTwoWeeks,
      });
      invites.countEmailsSince.mockResolvedValue(0);

      await service.sendByEmail('g1', 'admin', 'kamarad@example.cz', now);

      expect(invites.logEmail).toHaveBeenCalledWith('g1', now);
      expect(email.sendEmail).toHaveBeenCalledWith(
        'kamarad@example.cz',
        'Jana N. tě zve do skupiny Volejbal Letná',
        expect.stringContaining(
          `https://hobbyhub.test/pozvanka-do-skupiny/${CODE}`,
        ),
      );
    });

    it('needs a valid link first', async () => {
      const { service, invites, email } = setup();
      invites.findByGroup.mockResolvedValue({ code: CODE, expiresAt: now });

      await expect(
        codeOf(service.sendByEmail('g1', 'admin', 'a@b.cz', now)),
      ).resolves.toEqual({ status: 409, code: 'GROUP_INVITE_MISSING' });
      expect(email.sendEmail).not.toHaveBeenCalled();
    });

    it('stops at 20 a day per group', async () => {
      const { service, invites, email } = setup();
      invites.findByGroup.mockResolvedValue({
        code: CODE,
        expiresAt: inTwoWeeks,
      });
      invites.countEmailsSince.mockResolvedValue(20);

      await expect(
        codeOf(service.sendByEmail('g1', 'admin', 'a@b.cz', now)),
      ).resolves.toEqual({ status: 429, code: 'GROUP_INVITE_EMAIL_LIMIT' });
      expect(email.sendEmail).not.toHaveBeenCalled();
    });

    it('only an admin sends it', async () => {
      const { service, groups, email } = setup();
      groups.isActiveAdmin.mockResolvedValue(false);

      await expect(
        codeOf(service.sendByEmail('g1', 'member', 'a@b.cz', now)),
      ).resolves.toMatchObject({ status: 403 });
      expect(email.sendEmail).not.toHaveBeenCalled();
    });

    it('a failed send is 502 and never logs the address', async () => {
      const { service, invites, email } = setup();
      invites.findByGroup.mockResolvedValue({
        code: CODE,
        expiresAt: inTwoWeeks,
      });
      invites.countEmailsSince.mockResolvedValue(0);
      email.sendEmail.mockRejectedValue(new Error('smtp said a@b.cz'));
      const warn = jest
        .spyOn(service['logger'], 'warn')
        .mockImplementation(() => undefined);

      await expect(
        codeOf(service.sendByEmail('g1', 'admin', 'a@b.cz', now)),
      ).resolves.toEqual({ status: 502, code: 'GROUP_INVITE_EMAIL_FAILED' });
      expect(warn.mock.calls[0]![0]).not.toContain('a@b.cz');
    });
  });
});
