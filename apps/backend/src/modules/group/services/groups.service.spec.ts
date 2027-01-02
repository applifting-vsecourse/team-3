import { GroupDetail, GroupInput } from '@/modules/group/domain/group';
import { GroupRepository } from '@/modules/group/repositories/group.repository';
import { NotificationService } from '@/modules/notification/services/notification.service';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { mock, MockProxy } from 'jest-mock-extended';
import sharp from 'sharp';
import { GROUPS_LIMIT, GroupsService } from './groups.service';

const input: GroupInput = {
  name: 'Deskovky Holešovice',
  description: null,
  activityId: 'a-deskove-hry',
  localityId: 'l-praha-7',
  type: 'closed',
};

const aGroup = (id: string): GroupDetail => ({
  id,
  name: input.name,
  type: input.type,
  activity: {
    id: 'a-deskove-hry',
    slug: 'deskove-hry',
    name: 'Deskové hry',
    category: { id: 'c-hry', slug: 'hry', name: 'Hry', icon: 'dice' },
  },
  locality: { id: 'l-praha-7', slug: 'praha-7', name: 'Praha 7' },
  memberCount: 1,
  imageKey: null,
  description: null,
  status: 'active',
  admins: [{ id: 'u-petra', name: 'Petra Nováková', nickname: 'Petra' }],
  viewerMembership: null,
  recruitingPaused: false,
});

const setup = (): {
  repository: MockProxy<GroupRepository>;
  notifications: MockProxy<NotificationService>;
  service: GroupsService;
} => {
  const repository = mock<GroupRepository>();
  repository.catalogHas.mockResolvedValue({ activity: true, locality: true });
  // the writes go through unless a test races them (S-3)
  repository.createMembership.mockResolvedValue(true);
  repository.approveRequest.mockResolvedValue(true);
  repository.rejectRequest.mockResolvedValue(true);
  repository.deactivateGroup.mockResolvedValue({
    cancelled: [],
    requesters: [],
  });
  repository.updateGroup.mockResolvedValue([]);
  const notifications = mock<NotificationService>();
  return {
    repository,
    notifications,
    service: new GroupsService(repository, notifications),
  };
};

describe('GroupsService', () => {
  it('lists active groups with the filters and the limit', async () => {
    const { repository, service } = setup();
    repository.findActiveGroups.mockResolvedValue([aGroup('g1')]);
    const filters = { localityId: 'l-praha', activityIds: ['a-florbal'] };

    await expect(service.getActiveGroups(filters)).resolves.toHaveLength(1);
    expect(repository.findActiveGroups).toHaveBeenCalledWith({
      filters,
      limit: GROUPS_LIMIT,
    });
  });

  it('a visitor gets no membership and none is looked up (QA-05)', async () => {
    const { repository, service } = setup();
    repository.findActiveGroups.mockResolvedValue([aGroup('g1')]);

    const [group] = await service.getActiveGroups({}, null);

    expect(group).toEqual(aGroup('g1'));
    expect(repository.findViewerMemberships).not.toHaveBeenCalled();
  });

  it('a signed-in viewer gets their own membership on each group, in one query (QA-05)', async () => {
    const { repository, service } = setup();
    repository.findActiveGroups.mockResolvedValue([
      aGroup('g1'),
      aGroup('g2'),
      aGroup('g3'),
    ]);
    repository.findViewerMemberships.mockResolvedValue(
      new Map([
        ['g1', { role: 'admin', status: 'active' }],
        ['g2', { role: 'member', status: 'pending' }],
      ]),
    );

    const groups = await service.getActiveGroups({}, 'u9');

    expect(groups.map((group) => group.viewerMembership)).toEqual([
      { role: 'admin', status: 'active' },
      { role: 'member', status: 'pending' },
      null,
    ]);
    expect(repository.findViewerMemberships).toHaveBeenCalledTimes(1);
    expect(repository.findViewerMemberships).toHaveBeenCalledWith(
      ['g1', 'g2', 'g3'],
      'u9',
    );
  });

  it('an unknown group is a 404', async () => {
    const { repository, service } = setup();
    repository.findGroupById.mockResolvedValue(null);

    await expect(service.getGroup('nope')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('a group the superadmin deactivated is a 404 for everyone but them (#71)', async () => {
    const { repository, service } = setup();
    repository.findGroupById.mockResolvedValue({
      ...aGroup('g1'),
      status: 'hidden',
    });
    repository.isSuperadmin.mockImplementation(async (id) => id === 'admin');

    await expect(service.getGroup('g1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.getGroup('g1', 'u9')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.getGroup('g1', 'admin')).resolves.toMatchObject({
      status: 'hidden',
    });
  });

  describe('createGroup', () => {
    it('creates the group with the founder and returns it', async () => {
      const { repository, service } = setup();
      repository.createGroup.mockResolvedValue('g-new');
      repository.findGroupById.mockResolvedValue(aGroup('g-new'));

      await expect(service.createGroup(input, 'u-petra')).resolves.toEqual(
        aGroup('g-new'),
      );
      expect(repository.createGroup).toHaveBeenCalledWith(input, 'u-petra');
    });

    it.each([
      ['activity', { activity: false, locality: true }],
      ['locality', { activity: true, locality: false }],
    ])('an unknown %s is a 400 and nothing is written', async (_, found) => {
      const { repository, service } = setup();
      repository.catalogHas.mockResolvedValue(found);

      await expect(
        service.createGroup(input, 'u-petra'),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repository.createGroup).not.toHaveBeenCalled();
    });
  });

  describe('updateGroup', () => {
    it('an admin changes any field', async () => {
      const { repository, service } = setup();
      repository.findGroupById.mockResolvedValue(aGroup('g1'));
      repository.isActiveAdmin.mockResolvedValue(true);
      const patch = { name: 'Deskovky Letná', type: 'public' as const };

      await service.updateGroup('g1', patch, 'u-petra');

      expect(repository.isActiveAdmin).toHaveBeenCalledWith('g1', 'u-petra');
      expect(repository.updateGroup).toHaveBeenCalledWith('g1', patch, {
        approvePending: true,
      });
    });

    it('anyone else gets 403 and nothing is written', async () => {
      const { repository, service } = setup();
      repository.findGroupById.mockResolvedValue(aGroup('g1'));
      repository.isActiveAdmin.mockResolvedValue(false);

      await expect(
        service.updateGroup('g1', { name: 'Moje skupina' }, 'u-jakub'),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(repository.updateGroup).not.toHaveBeenCalled();
    });

    it("another admin saved meanwhile: 409, their change isn't undone (QA-A434)", async () => {
      const { repository, service } = setup();
      repository.findGroupById.mockResolvedValue(aGroup('g1'));
      repository.isActiveAdmin.mockResolvedValue(true);
      repository.updateGroup.mockResolvedValue(null);
      const opened = new Date('2026-12-06T10:00:00.000Z');

      await expect(
        service.updateGroup('g1', { name: 'Nový název' }, 'admin', opened),
      ).rejects.toMatchObject({
        response: { code: 'GROUP_CHANGED_MEANWHILE' },
      });
      expect(repository.updateGroup).toHaveBeenCalledWith(
        'g1',
        { name: 'Nový název' },
        expect.objectContaining({ expectedUpdatedAt: opened }),
      );
    });

    it('an unknown group is a 404 before the admin check', async () => {
      const { repository, service } = setup();
      repository.findGroupById.mockResolvedValue(null);

      await expect(
        service.updateGroup('nope', { name: 'X' }, 'u-petra'),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.isActiveAdmin).not.toHaveBeenCalled();
    });

    it('a changed activity is checked against the catalog', async () => {
      const { repository, service } = setup();
      repository.findGroupById.mockResolvedValue(aGroup('g1'));
      repository.isActiveAdmin.mockResolvedValue(true);
      repository.catalogHas.mockResolvedValue({
        activity: false,
        locality: true,
      });

      await expect(
        service.updateGroup('g1', { activityId: 'a-nope' }, 'u-petra'),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repository.catalogHas).toHaveBeenCalledWith({
        activityId: 'a-nope',
      });
      expect(repository.updateGroup).not.toHaveBeenCalled();
    });
  });

  it('a closed group made public lets its waiting requests in', async () => {
    const { repository, service } = setup();
    repository.findGroupById.mockResolvedValue(aGroup('g1'));
    repository.isActiveAdmin.mockResolvedValue(true);

    await service.updateGroup('g1', { name: 'Jiný název' }, 'u-petra');
    expect(repository.updateGroup).toHaveBeenLastCalledWith(
      'g1',
      { name: 'Jiný název' },
      { approvePending: false },
    );

    await service.updateGroup('g1', { type: 'public' }, 'u-petra');
    expect(repository.updateGroup).toHaveBeenLastCalledWith(
      'g1',
      { type: 'public' },
      { approvePending: true },
    );
  });

  it('who a public group let in hears of it, as from an admin (QA-A094)', async () => {
    const { repository, notifications, service } = setup();
    repository.findGroupById.mockResolvedValue(aGroup('g1'));
    repository.isActiveAdmin.mockResolvedValue(true);
    repository.updateGroup.mockResolvedValue(['u-jakub', 'u-eva']);

    await service.updateGroup('g1', { type: 'public' }, 'u-petra');

    expect(notifications.notify).toHaveBeenCalledTimes(2);
    expect(notifications.notify).toHaveBeenCalledWith({
      type: 'group-request-decided',
      groupId: 'g1',
      userId: 'u-jakub',
      outcome: 'approved',
    });
    expect(notifications.notify).toHaveBeenCalledWith({
      type: 'group-request-decided',
      groupId: 'g1',
      userId: 'u-eva',
      outcome: 'approved',
    });
  });

  describe('paused recruiting (#606)', () => {
    it('an admin turns it on; waiting requests are not approved or removed', async () => {
      const { repository, service } = setup();
      repository.findGroupById.mockResolvedValue(aGroup('g1'));
      repository.isActiveAdmin.mockResolvedValue(true);

      await service.updateGroup('g1', { recruitingPaused: true }, 'u-petra');

      expect(repository.updateGroup).toHaveBeenCalledWith(
        'g1',
        { recruitingPaused: true },
        { approvePending: false },
      );
      expect(repository.rejectRequest).not.toHaveBeenCalled();
    });

    it('joining is refused with 409 and nothing is written or sent', async () => {
      const { repository, notifications, service } = setup();
      repository.findGroupById.mockResolvedValue({
        ...aGroup('g1'),
        recruitingPaused: true,
      });

      await expect(service.join('g1', 'u-jakub', 'Ahoj')).rejects.toMatchObject(
        {
          response: { code: 'GROUP_NOT_RECRUITING' },
        },
      );
      expect(repository.createMembership).not.toHaveBeenCalled();
      expect(notifications.notify).not.toHaveBeenCalled();
    });

    it('a waiting request can still be approved', async () => {
      const { repository, service } = setup();
      repository.findGroupById.mockResolvedValue({
        ...aGroup('g1'),
        recruitingPaused: true,
      });
      repository.isActiveAdmin.mockResolvedValue(true);
      repository.findMembership.mockResolvedValue({
        role: 'member',
        status: 'pending',
      });

      await service.approveRequest('g1', 'u-petra', 'u-jakub');

      expect(repository.approveRequest).toHaveBeenCalledWith('g1', 'u-jakub');
    });
  });

  describe('join', () => {
    it('joining a public group makes a member at once', async () => {
      const { repository, service } = setup();
      repository.findGroupById.mockResolvedValue({
        ...aGroup('g1'),
        type: 'public',
      });

      await expect(service.join('g1', 'u-jakub')).resolves.toEqual({
        status: 'active',
      });
      expect(repository.findGroupById).toHaveBeenCalledWith('g1', 'u-jakub');
      expect(repository.createMembership).toHaveBeenCalledWith(
        'g1',
        'u-jakub',
        'active',
        null,
      );
    });

    it('a closed group gets a request', async () => {
      const { repository, service } = setup();
      repository.findGroupById.mockResolvedValue(aGroup('g1'));

      await expect(service.join('g1', 'u-jakub')).resolves.toEqual({
        status: 'pending',
      });
      expect(repository.createMembership).toHaveBeenCalledWith(
        'g1',
        'u-jakub',
        'pending',
        null,
      );
    });

    it('a request tells the admins, with its message (#86)', async () => {
      const { repository, notifications, service } = setup();
      repository.findGroupById.mockResolvedValue(aGroup('g1'));

      await service.join('g1', 'u-jakub', 'Hraju dva roky.');

      expect(notifications.notify).toHaveBeenCalledWith({
        type: 'group-join-request',
        groupId: 'g1',
        applicantId: 'u-jakub',
        message: 'Hraju dva roky.',
      });
    });

    it('joining a public group at once tells nobody', async () => {
      const { repository, notifications, service } = setup();
      repository.findGroupById.mockResolvedValue({
        ...aGroup('g1'),
        type: 'public',
      });

      await service.join('g1', 'u-jakub');

      expect(notifications.notify).not.toHaveBeenCalled();
    });

    it('a request passes its message on to be saved (#175)', async () => {
      const { repository, service } = setup();
      repository.findGroupById.mockResolvedValue(aGroup('g1'));

      await service.join('g1', 'u-jakub', 'Ahoj, hraju rád.');
      expect(repository.createMembership).toHaveBeenCalledWith(
        'g1',
        'u-jakub',
        'pending',
        'Ahoj, hraju rád.',
      );
    });

    it('asking twice writes nothing the second time', async () => {
      const { repository, service } = setup();
      repository.findGroupById.mockResolvedValue({
        ...aGroup('g1'),
        viewerMembership: { role: 'member', status: 'pending' },
      });

      await expect(service.join('g1', 'u-jakub')).resolves.toEqual({
        status: 'pending',
      });
      expect(repository.createMembership).not.toHaveBeenCalled();
    });

    it('a second „Přidat se“ at the same moment ends as the first, told once (S-3)', async () => {
      const { repository, notifications, service } = setup();
      repository.findGroupById.mockResolvedValue(aGroup('g1'));
      // the first click wrote the request between this one's read and write
      repository.createMembership.mockResolvedValue(false);
      repository.findMembership.mockResolvedValue({
        role: 'member',
        status: 'pending',
      });

      await expect(service.join('g1', 'u-jakub')).resolves.toEqual({
        status: 'pending',
      });
      expect(repository.findMembership).toHaveBeenCalledWith('g1', 'u-jakub');
      expect(notifications.notify).not.toHaveBeenCalled();
    });

    it('a membership that went again before it could be read is a 409 MEMBERSHIP_CHANGED, not a 500 (S-3)', async () => {
      const { repository, service } = setup();
      repository.findGroupById.mockResolvedValue(aGroup('g1'));
      repository.createMembership.mockResolvedValue(false);
      repository.findMembership.mockResolvedValue(null);

      await expect(service.join('g1', 'u-jakub')).rejects.toMatchObject({
        status: 409,
        response: { code: 'MEMBERSHIP_CHANGED' },
      });
    });

    it('a deactivated group is a 409 and a blocked user a 403', async () => {
      const { repository, service } = setup();
      repository.findGroupById.mockResolvedValueOnce({
        ...aGroup('g1'),
        status: 'inactive',
      });
      await expect(service.join('g1', 'u-jakub')).rejects.toBeInstanceOf(
        ConflictException,
      );

      repository.findGroupById.mockResolvedValueOnce({
        ...aGroup('g1'),
        viewerMembership: { role: 'member', status: 'blocked' },
      });
      await expect(service.join('g1', 'u-jakub')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(repository.createMembership).not.toHaveBeenCalled();
    });
  });

  describe('leave', () => {
    it('a member leaves', async () => {
      const { repository, service } = setup();
      repository.findGroupById.mockResolvedValue({
        ...aGroup('g1'),
        viewerMembership: { role: 'member', status: 'active' },
      });
      repository.countActiveAdmins.mockResolvedValue(1);

      repository.leaveGroup.mockResolvedValue([]);
      const now = new Date('2026-11-19T10:00:00.000Z');

      await service.leave('g1', 'u-jakub', now);
      // with the places on the members-only events, in one transaction (#266)
      expect(repository.leaveGroup).toHaveBeenCalledWith('g1', 'u-jakub', now);
    });

    it('the last admin can not leave (409 LAST_ADMIN)', async () => {
      const { repository, notifications, service } = setup();
      repository.findGroupById.mockResolvedValue({
        ...aGroup('g1'),
        viewerMembership: { role: 'admin', status: 'active' },
      });
      repository.countActiveAdmins.mockResolvedValue(1);

      await expect(service.leave('g1', 'u-petra')).rejects.toMatchObject({
        response: { code: 'LAST_ADMIN' },
      });
      expect(repository.leaveGroup).not.toHaveBeenCalled();
      expect(notifications.notify).not.toHaveBeenCalled();
    });

    it('the other admin left first, so the repository finds this one last: 409 LAST_ADMIN, nobody told (#594, BE-1)', async () => {
      const { repository, notifications, service } = setup();
      repository.findGroupById.mockResolvedValue({
        ...aGroup('g1'),
        viewerMembership: { role: 'admin', status: 'active' },
      });
      // the quick check saw two admins, the transaction under the lock one
      repository.countActiveAdmins.mockResolvedValue(2);
      repository.leaveGroup.mockResolvedValue(null);

      await expect(service.leave('g1', 'u-petra')).rejects.toMatchObject({
        response: { code: 'LAST_ADMIN' },
      });
      expect(notifications.notify).not.toHaveBeenCalled();
    });

    describe('the organizers hear of the freed places (#266, #398)', () => {
      const asMember = (): ReturnType<typeof setup> => {
        const context = setup();
        context.repository.findGroupById.mockResolvedValue({
          ...aGroup('g1'),
          viewerMembership: { role: 'member', status: 'active' },
        });
        context.repository.countActiveAdmins.mockResolvedValue(1);
        return context;
      };
      const left = (eventId: string): unknown => ({
        type: 'participant-left',
        eventId,
        participantId: 'u-jakub',
      });
      // PO-08 (#547): and whoever waits for a place hears it is free
      const freed = (eventId: string): unknown => ({
        type: 'place-freed',
        eventId,
      });

      it('one event: its organizer gets participant-left, as when leaving the event', async () => {
        const { repository, notifications, service } = asMember();
        repository.leaveGroup.mockResolvedValue([
          { eventId: 'e1', assigned: [] },
        ]);

        await service.leave('g1', 'u-jakub');

        expect(notifications.notify.mock.calls).toEqual([
          [left('e1')],
          [freed('e1')],
        ]);
        // only once the transaction has committed
        expect(repository.leaveGroup.mock.invocationCallOrder[0]!).toBeLessThan(
          notifications.notify.mock.invocationCallOrder[0]!,
        );
      });

      it('more events: one participant-left for each', async () => {
        const { repository, notifications, service } = asMember();
        repository.leaveGroup.mockResolvedValue([
          { eventId: 'e1', assigned: [] },
          { eventId: 'e2', assigned: [] },
          { eventId: 'e3', assigned: [] },
        ]);

        await service.leave('g1', 'u-jakub');

        expect(notifications.notify.mock.calls).toEqual([
          [left('e1')],
          [freed('e1')],
          [left('e2')],
          [freed('e2')],
          [left('e3')],
          [freed('e3')],
        ]);
      });

      it('only waiting requests withdrawn: nobody is told, as today', async () => {
        const { repository, notifications, service } = asMember();
        repository.leaveGroup.mockResolvedValue([]);

        await service.leave('g1', 'u-jakub');

        expect(notifications.notify).not.toHaveBeenCalled();
      });

      it('a failed transaction tells nobody', async () => {
        const { repository, notifications, service } = asMember();
        repository.leaveGroup.mockRejectedValue(new Error('serialization'));

        await expect(service.leave('g1', 'u-jakub')).rejects.toThrow();
        expect(notifications.notify).not.toHaveBeenCalled();
      });

      it("a notification that fails doesn't undo the leave, and the others still go", async () => {
        const { repository, notifications, service } = asMember();
        repository.leaveGroup.mockResolvedValue([
          { eventId: 'e1', assigned: [] },
          { eventId: 'e2', assigned: [] },
        ]);
        notifications.notify.mockImplementationOnce(() => {
          throw new Error('queue down');
        });

        await expect(service.leave('g1', 'u-jakub')).resolves.toBeUndefined();
        expect(notifications.notify).toHaveBeenCalledWith(left('e2'));
      });

      it('participant-left failing still tells the waitlist of the same event (review #550)', async () => {
        const { repository, notifications, service } = asMember();
        repository.leaveGroup.mockResolvedValue([
          { eventId: 'e1', assigned: [] },
        ]);
        notifications.notify.mockImplementationOnce(() => {
          throw new Error('queue down');
        });

        await service.leave('g1', 'u-jakub');

        expect(notifications.notify.mock.calls).toEqual([
          [left('e1')],
          [freed('e1')],
        ]);
      });

      it('who got the place from the waitlist hears of it, and the organizer of them (#79)', async () => {
        const { repository, notifications, service } = asMember();
        repository.leaveGroup.mockResolvedValue([
          { eventId: 'e1', assigned: ['u-eva'] },
        ]);

        await service.leave('g1', 'u-jakub');

        expect(notifications.notify.mock.calls).toEqual([
          [left('e1')],
          [{ type: 'place-assigned', eventId: 'e1', participantId: 'u-eva' }],
          [
            {
              type: 'participant-joined',
              eventId: 'e1',
              participantId: 'u-eva',
            },
          ],
          [freed('e1')],
        ]);
      });

      it('place-freed failing still tells the organizer of the next event', async () => {
        const { repository, notifications, service } = asMember();
        repository.leaveGroup.mockResolvedValue([
          { eventId: 'e1', assigned: [] },
          { eventId: 'e2', assigned: [] },
        ]);
        notifications.notify
          .mockImplementationOnce(() => undefined)
          .mockImplementationOnce(() => {
            throw new Error('queue down');
          });

        await service.leave('g1', 'u-jakub');

        expect(notifications.notify).toHaveBeenCalledWith(left('e2'));
        expect(notifications.notify).toHaveBeenCalledWith(freed('e2'));
      });
    });
  });

  describe('requests', () => {
    it('only an admin sees the members and handles requests (403)', async () => {
      const { repository, service } = setup();
      repository.findGroupById.mockResolvedValue(aGroup('g1'));
      repository.isActiveAdmin.mockResolvedValue(false);

      await expect(service.getMembers('g1', 'u-jakub')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      await expect(
        service.approveRequest('g1', 'u-jakub', 'u-petr'),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        service.rejectRequest('g1', 'u-jakub', 'u-petr'),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(repository.findMembers).not.toHaveBeenCalled();
      expect(repository.approveRequest).not.toHaveBeenCalled();
      expect(repository.rejectRequest).not.toHaveBeenCalled();
    });

    it('an admin approves a pending request, and the applicant hears of it (#86)', async () => {
      const { repository, notifications, service } = setup();
      repository.findGroupById.mockResolvedValue(aGroup('g1'));
      repository.isActiveAdmin.mockResolvedValue(true);
      repository.findMembership.mockResolvedValue({
        role: 'member',
        status: 'pending',
      });

      await service.approveRequest('g1', 'u-petra', 'u-jakub');
      expect(repository.isActiveAdmin).toHaveBeenCalledWith('g1', 'u-petra');
      expect(repository.approveRequest).toHaveBeenCalledWith('g1', 'u-jakub');
      expect(notifications.notify).toHaveBeenCalledWith({
        type: 'group-request-decided',
        groupId: 'g1',
        userId: 'u-jakub',
        outcome: 'approved',
      });
    });

    it('rejecting removes the request, and the applicant hears of it (#86)', async () => {
      const { repository, notifications, service } = setup();
      repository.findGroupById.mockResolvedValue(aGroup('g1'));
      repository.isActiveAdmin.mockResolvedValue(true);
      repository.findMembership.mockResolvedValue({
        role: 'member',
        status: 'pending',
      });

      await service.rejectRequest('g1', 'u-petra', 'u-jakub');
      expect(repository.rejectRequest).toHaveBeenCalledWith('g1', 'u-jakub');
      expect(notifications.notify).toHaveBeenCalledWith({
        type: 'group-request-decided',
        groupId: 'g1',
        userId: 'u-jakub',
        outcome: 'rejected',
      });
    });

    it('a request handled already is a 409, nothing is written or told', async () => {
      const { repository, notifications, service } = setup();
      repository.findGroupById.mockResolvedValue(aGroup('g1'));
      repository.isActiveAdmin.mockResolvedValue(true);
      repository.findMembership.mockResolvedValue({
        role: 'member',
        status: 'active',
      });

      await expect(
        service.rejectRequest('g1', 'u-petra', 'u-jakub'),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(repository.rejectRequest).not.toHaveBeenCalled();
      expect(notifications.notify).not.toHaveBeenCalled();
    });

    it('a request another admin decided meanwhile is a 409, nobody is told (S-3)', async () => {
      const { repository, notifications, service } = setup();
      repository.findGroupById.mockResolvedValue(aGroup('g1'));
      repository.isActiveAdmin.mockResolvedValue(true);
      // still pending when checked, decided before the write
      repository.findMembership.mockResolvedValue({
        role: 'member',
        status: 'pending',
      });
      repository.approveRequest.mockResolvedValue(false);
      repository.rejectRequest.mockResolvedValue(false);
      const late = { status: 409, response: { code: 'NOT_PENDING' } };

      await expect(
        service.approveRequest('g1', 'u-petra', 'u-jakub'),
      ).rejects.toMatchObject(late);
      await expect(
        service.rejectRequest('g1', 'u-pavel', 'u-jakub'),
      ).rejects.toMatchObject(late);
      expect(notifications.notify).not.toHaveBeenCalled();
    });
  });

  describe('transferAdmin (#466)', () => {
    it('an admin hands the group over to an active member', async () => {
      const { repository, service, notifications } = setup();
      repository.findGroupById.mockResolvedValue(aGroup('g1'));
      repository.isActiveAdmin.mockResolvedValue(true);
      repository.findMembership.mockResolvedValue({
        role: 'member',
        status: 'active',
      });
      repository.transferAdmin.mockResolvedValue(true);

      await service.transferAdmin('g1', 'u-petra', 'u-jakub');

      expect(repository.transferAdmin).toHaveBeenCalledWith(
        'g1',
        'u-petra',
        'u-jakub',
      );
      // review #509: the new admin hears of it
      expect(notifications.notify).toHaveBeenCalledWith({
        type: 'group-request-decided',
        groupId: 'g1',
        userId: 'u-jakub',
        outcome: 'admin',
      });
    });

    it('anyone but an admin gets 403 and nothing is written', async () => {
      const { repository, service } = setup();
      repository.findGroupById.mockResolvedValue(aGroup('g1'));
      repository.isActiveAdmin.mockResolvedValue(false);

      await expect(
        service.transferAdmin('g1', 'u-jakub', 'u-eva'),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(repository.transferAdmin).not.toHaveBeenCalled();
    });

    it('a request or someone outside is 409 NOT_ACTIVE_MEMBER, nothing written', async () => {
      const { repository, service } = setup();
      repository.findGroupById.mockResolvedValue(aGroup('g1'));
      repository.isActiveAdmin.mockResolvedValue(true);
      repository.findMembership.mockResolvedValue({
        role: 'member',
        status: 'pending',
      });

      await expect(
        service.transferAdmin('g1', 'u-petra', 'u-eva'),
      ).rejects.toMatchObject({ response: { code: 'NOT_ACTIVE_MEMBER' } });
      expect(repository.transferAdmin).not.toHaveBeenCalled();
    });

    it('a member who left meanwhile: 409, as the write found nobody (S-3)', async () => {
      const { repository, service } = setup();
      repository.findGroupById.mockResolvedValue(aGroup('g1'));
      repository.isActiveAdmin.mockResolvedValue(true);
      repository.findMembership.mockResolvedValue({
        role: 'member',
        status: 'active',
      });
      repository.transferAdmin.mockResolvedValue(false);

      await expect(
        service.transferAdmin('g1', 'u-petra', 'u-jakub'),
      ).rejects.toMatchObject({ response: { code: 'NOT_ACTIVE_MEMBER' } });
    });
  });

  describe('removeMember, blockMember, unblockMember (#63)', () => {
    const now = new Date('2026-12-04T10:00:00.000Z');
    const asAdmin = (
      membership: {
        role: 'admin' | 'member';
        status: 'active' | 'pending' | 'blocked';
      } | null,
    ) => {
      const context = setup();
      context.repository.findGroupById.mockResolvedValue(aGroup('g1'));
      context.repository.isActiveAdmin.mockResolvedValue(true);
      context.repository.findMembership.mockResolvedValue(membership);
      return context;
    };

    it('an admin removes a member: their freed places tell the organizers, they hear of it', async () => {
      const { repository, service, notifications } = asAdmin({
        role: 'member',
        status: 'active',
      });
      repository.removeMember.mockResolvedValue([
        { eventId: 'e1', assigned: [] },
      ]);

      await service.removeMember('g1', 'u-petra', 'u-jakub', now);

      expect(repository.removeMember).toHaveBeenCalledWith(
        'g1',
        'u-jakub',
        now,
      );
      expect(notifications.notify.mock.calls.map(([n]) => n)).toEqual([
        {
          type: 'group-member-removed',
          groupId: 'g1',
          userId: 'u-jakub',
          outcome: 'removed',
        },
        {
          type: 'participant-left',
          eventId: 'e1',
          participantId: 'u-jakub',
          reason: 'removed',
        },
        { type: 'place-freed', eventId: 'e1' },
      ]);
    });

    it('an admin blocks an applicant: blocked, and told so', async () => {
      const { repository, service, notifications } = asAdmin({
        role: 'member',
        status: 'pending',
      });
      repository.blockMember.mockResolvedValue([]);

      await service.blockMember('g1', 'u-petra', 'u-jakub', now);

      expect(repository.blockMember).toHaveBeenCalledWith('g1', 'u-jakub', now);
      expect(notifications.notify).toHaveBeenCalledWith({
        type: 'group-member-removed',
        groupId: 'g1',
        userId: 'u-jakub',
        outcome: 'blocked',
      });
    });

    it('anyone but an admin gets 403 and nothing is written', async () => {
      const { repository, service } = asAdmin({
        role: 'member',
        status: 'active',
      });
      repository.isActiveAdmin.mockResolvedValue(false);

      await expect(
        service.removeMember('g1', 'u-eva', 'u-jakub'),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        service.blockMember('g1', 'u-eva', 'u-jakub'),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        service.unblockMember('g1', 'u-eva', 'u-jakub'),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(repository.removeMember).not.toHaveBeenCalled();
      expect(repository.blockMember).not.toHaveBeenCalled();
      expect(repository.unblockMember).not.toHaveBeenCalled();
    });

    it('another admin is neither removed nor blocked (B-054): 409, nothing written', async () => {
      const { repository, service } = asAdmin({
        role: 'admin',
        status: 'active',
      });

      await expect(
        service.removeMember('g1', 'u-petra', 'u-tomas'),
      ).rejects.toMatchObject({
        response: { code: 'NOT_REMOVABLE' },
      });
      await expect(
        service.blockMember('g1', 'u-petra', 'u-tomas'),
      ).rejects.toMatchObject({
        response: { code: 'NOT_BLOCKABLE' },
      });
      expect(repository.removeMember).not.toHaveBeenCalled();
      expect(repository.blockMember).not.toHaveBeenCalled();
    });

    it('changed meanwhile (S-3): 409 and nobody is told', async () => {
      const { repository, service, notifications } = asAdmin({
        role: 'member',
        status: 'active',
      });
      repository.removeMember.mockResolvedValue(null);
      repository.blockMember.mockResolvedValue(null);

      await expect(
        service.removeMember('g1', 'u-petra', 'u-jakub'),
      ).rejects.toMatchObject({
        response: { code: 'NOT_REMOVABLE' },
      });
      await expect(
        service.blockMember('g1', 'u-petra', 'u-jakub'),
      ).rejects.toMatchObject({
        response: { code: 'NOT_BLOCKABLE' },
      });
      expect(notifications.notify).not.toHaveBeenCalled();
    });

    it('unblocks only someone blocked, telling nobody', async () => {
      const { repository, service, notifications } = asAdmin({
        role: 'member',
        status: 'blocked',
      });
      repository.unblockMember.mockResolvedValue(true);

      await service.unblockMember('g1', 'u-petra', 'u-jakub');

      expect(repository.unblockMember).toHaveBeenCalledWith('g1', 'u-jakub');
      expect(notifications.notify).not.toHaveBeenCalled();
    });

    it('unblocking someone not blocked: 409 NOT_BLOCKED', async () => {
      const { repository, service } = asAdmin({
        role: 'member',
        status: 'active',
      });

      await expect(
        service.unblockMember('g1', 'u-petra', 'u-jakub'),
      ).rejects.toMatchObject({
        response: { code: 'NOT_BLOCKED' },
      });
      expect(repository.unblockMember).not.toHaveBeenCalled();
    });

    it('an inactive group: 409 GROUP_INACTIVE', async () => {
      const { repository, service } = asAdmin({
        role: 'member',
        status: 'active',
      });
      repository.findGroupById.mockResolvedValue({
        ...aGroup('g1'),
        status: 'inactive',
      });

      await expect(
        service.blockMember('g1', 'u-petra', 'u-jakub'),
      ).rejects.toMatchObject({
        response: { code: 'GROUP_INACTIVE' },
      });
    });
  });

  describe('deactivateGroup (B-051)', () => {
    it('an admin deactivates the group', async () => {
      const { repository, service } = setup();
      repository.findGroupById.mockResolvedValue(aGroup('g1'));
      repository.isActiveAdmin.mockResolvedValue(true);

      await service.deactivateGroup('g1', 'u-petra');

      expect(repository.isActiveAdmin).toHaveBeenCalledWith('g1', 'u-petra');
      expect(repository.deactivateGroup).toHaveBeenCalledWith(
        'g1',
        expect.any(Date),
      );
    });

    // #463: a cancel by deactivation is a cancel: its people hear of it
    it("tells the people of each event it cancelled, as the organizer's cancel does", async () => {
      const { repository, service, notifications } = setup();
      repository.findGroupById.mockResolvedValue(aGroup('g1'));
      repository.isActiveAdmin.mockResolvedValue(true);
      repository.deactivateGroup.mockResolvedValue({
        cancelled: ['e1', 'e2'],
        requesters: [],
      });

      await service.deactivateGroup('g1', 'u-petra');

      expect(notifications.notify).toHaveBeenCalledTimes(3);
      expect(notifications.notify).toHaveBeenCalledWith({
        type: 'event-cancelled',
        eventId: 'e1',
        deactivatedGroupId: 'g1',
      });
      expect(notifications.notify).toHaveBeenCalledWith({
        type: 'event-cancelled',
        eventId: 'e2',
        deactivatedGroupId: 'g1',
      });
    });

    it('tells who waited with a request that it ended with the group (QA-A097)', async () => {
      const { repository, service, notifications } = setup();
      repository.findGroupById.mockResolvedValue(aGroup('g1'));
      repository.isActiveAdmin.mockResolvedValue(true);
      repository.deactivateGroup.mockResolvedValue({
        cancelled: [],
        requesters: ['u-eva'],
      });

      await service.deactivateGroup('g1', 'u-petra');

      expect(notifications.notify).toHaveBeenCalledWith({
        type: 'group-request-decided',
        groupId: 'g1',
        userId: 'u-eva',
        outcome: 'ended',
      });
    });

    // #463, B-051, Figma E-01 type 10: the members, not the admin who did it
    it('tells the active members the group is no longer active', async () => {
      const { repository, service, notifications } = setup();
      repository.findGroupById.mockResolvedValue(aGroup('g1'));
      repository.isActiveAdmin.mockResolvedValue(true);
      repository.deactivateGroup.mockResolvedValue({
        cancelled: [],
        requesters: [],
      });

      await service.deactivateGroup('g1', 'u-petra');

      expect(notifications.notify).toHaveBeenCalledTimes(1);
      expect(notifications.notify).toHaveBeenCalledWith({
        type: 'group-deactivated',
        groupId: 'g1',
        byUserId: 'u-petra',
      });
    });

    // two admins at the same moment: the members hear of it once (#463), and
    // the second admin gets the 409 of a group deactivated already
    it('deactivated meanwhile by another admin: 409, nobody is told again', async () => {
      const { repository, service, notifications } = setup();
      repository.findGroupById.mockResolvedValue(aGroup('g1'));
      repository.isActiveAdmin.mockResolvedValue(true);
      repository.deactivateGroup.mockResolvedValue(null);

      await expect(
        service.deactivateGroup('g1', 'u-petra'),
      ).rejects.toMatchObject({
        status: 409,
        response: { code: 'GROUP_INACTIVE' },
      });

      expect(notifications.notify).not.toHaveBeenCalled();
    });

    it('anyone else gets 403 and nothing is written', async () => {
      const { repository, service } = setup();
      repository.findGroupById.mockResolvedValue(aGroup('g1'));
      repository.isActiveAdmin.mockResolvedValue(false);

      await expect(
        service.deactivateGroup('g1', 'u-jakub'),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(repository.deactivateGroup).not.toHaveBeenCalled();
    });

    // the account deletion (#64, review #514) deactivates through it too
    it('deactivateAndNotify tells the same people without an admin check', async () => {
      const { repository, service, notifications } = setup();
      const at = new Date('2026-11-29T10:00:00Z');
      repository.deactivateGroup.mockResolvedValue({
        cancelled: ['e1'],
        requesters: [],
      });

      await expect(
        service.deactivateAndNotify('g1', at, 'u-petra'),
      ).resolves.toEqual(['e1']);

      expect(repository.isActiveAdmin).not.toHaveBeenCalled();
      expect(repository.deactivateGroup).toHaveBeenCalledWith('g1', at);
      expect(notifications.notify).toHaveBeenCalledTimes(2);
      expect(notifications.notify).toHaveBeenCalledWith({
        type: 'group-deactivated',
        groupId: 'g1',
        byUserId: 'u-petra',
      });
      expect(notifications.notify).toHaveBeenCalledWith({
        type: 'event-cancelled',
        eventId: 'e1',
        deactivatedGroupId: 'g1',
      });
    });

    it('a deactivated group is read-only: 409 GROUP_INACTIVE, nothing is written', async () => {
      const { repository, service } = setup();
      repository.findGroupById.mockResolvedValue({
        ...aGroup('g1'),
        status: 'inactive',
        viewerMembership: { role: 'admin', status: 'active' },
      });
      repository.isActiveAdmin.mockResolvedValue(true);
      repository.countActiveAdmins.mockResolvedValue(2);
      const inactive = { response: { code: 'GROUP_INACTIVE' } };

      await expect(
        service.deactivateGroup('g1', 'u-petra'),
      ).rejects.toMatchObject(inactive);
      await expect(
        service.updateGroup('g1', { name: 'Nový název' }, 'u-petra'),
      ).rejects.toMatchObject(inactive);
      await expect(service.getMembers('g1', 'u-petra')).rejects.toMatchObject(
        inactive,
      );
      await expect(
        service.approveRequest('g1', 'u-petra', 'u-jakub'),
      ).rejects.toMatchObject(inactive);
      await expect(service.leave('g1', 'u-petra')).rejects.toMatchObject(
        inactive,
      );
      // nobody joins or asks to join either
      await expect(service.join('g1', 'u-jakub')).rejects.toMatchObject(
        inactive,
      );

      expect(repository.deactivateGroup).not.toHaveBeenCalled();
      expect(repository.updateGroup).not.toHaveBeenCalled();
      expect(repository.findMembers).not.toHaveBeenCalled();
      expect(repository.approveRequest).not.toHaveBeenCalled();
      expect(repository.leaveGroup).not.toHaveBeenCalled();
      expect(repository.createMembership).not.toHaveBeenCalled();
      expect(repository.rejectRequest).not.toHaveBeenCalled();
    });
  });

  describe('announcements (#194)', () => {
    // 00:30 on 8 Nov in Prague, still 7 Nov in UTC: the day began at 23:00 UTC
    const now = new Date('2026-11-07T23:30:00.000Z');
    const pragueMidnight = new Date('2026-11-07T23:00:00.000Z');
    const announcement = {
      id: 'an1',
      subject: 'Přes svátky se nehraje',
      body: 'Pauza do 6. 1.',
      createdAt: now,
      sender: { id: 'u-petra', name: 'Petra', nickname: 'Petra' },
    };
    const input = { subject: announcement.subject, body: announcement.body };
    const admin = { role: 'admin', status: 'active' } as const;
    const member = { role: 'member', status: 'active' } as const;

    describe('getAnnouncements', () => {
      it('a member reads them, without a count to send', async () => {
        const { repository, service } = setup();
        repository.findGroupById.mockResolvedValue({
          ...aGroup('g1'),
          viewerMembership: member,
        });
        repository.findAnnouncements.mockResolvedValue([announcement]);
        repository.countAnnouncements.mockResolvedValue(70);

        await expect(
          service.getAnnouncements('g1', 'u-jakub', now),
        ).resolves.toEqual({
          announcements: [announcement],
          total: 70,
          remainingToday: null,
        });
        expect(repository.findAnnouncements).toHaveBeenCalledWith('g1', 50);
        expect(repository.countAnnouncementsSince).not.toHaveBeenCalled();
      });

      it("an admin also learns what is left of today's limit, counted from Prague midnight", async () => {
        const { repository, service } = setup();
        repository.findGroupById.mockResolvedValue({
          ...aGroup('g1'),
          viewerMembership: admin,
        });
        repository.findAnnouncements.mockResolvedValue([]);
        repository.countAnnouncementsSince.mockResolvedValue(1);

        await expect(
          service.getAnnouncements('g1', 'u-petra', now),
        ).resolves.toMatchObject({ remainingToday: 9 });
        expect(repository.countAnnouncementsSince).toHaveBeenCalledWith(
          'g1',
          pragueMidnight,
        );
      });

      it('in a deactivated group they stay readable, but nothing is left to send', async () => {
        const { repository, service } = setup();
        repository.findGroupById.mockResolvedValue({
          ...aGroup('g1'),
          status: 'inactive',
          viewerMembership: admin,
        });
        repository.findAnnouncements.mockResolvedValue([announcement]);
        repository.countAnnouncements.mockResolvedValue(1);

        await expect(
          service.getAnnouncements('g1', 'u-petra', now),
        ).resolves.toEqual({
          announcements: [announcement],
          total: 1,
          remainingToday: null,
        });
      });

      it.each([
        ['a non-member', null],
        ['an applicant', { role: 'member', status: 'pending' } as const],
        ['a blocked member', { role: 'member', status: 'blocked' } as const],
      ])('%s gets 403 NOT_GROUP_MEMBER', async (_who, viewerMembership) => {
        const { repository, service } = setup();
        repository.findGroupById.mockResolvedValue({
          ...aGroup('g1'),
          viewerMembership,
        });

        const error = await service
          .getAnnouncements('g1', 'u-cizi', now)
          .catch((e: unknown) => e);
        expect(error).toBeInstanceOf(ForbiddenException);
        expect((error as ForbiddenException).getResponse()).toMatchObject({
          code: 'NOT_GROUP_MEMBER',
        });
        expect(repository.findAnnouncements).not.toHaveBeenCalled();
      });
    });

    describe('sendAnnouncement', () => {
      const asAdmin = (): ReturnType<typeof setup> => {
        const context = setup();
        context.repository.findGroupById.mockResolvedValue(aGroup('g1'));
        context.repository.isActiveAdmin.mockResolvedValue(true);
        return context;
      };

      it('an admin sends it; the limit counts from Prague midnight and the members get an e-mail', async () => {
        const { repository, notifications, service } = asAdmin();
        repository.createAnnouncement.mockResolvedValue({
          ok: true,
          announcement,
        });

        await expect(
          service.sendAnnouncement('g1', 'u-petra', input, now),
        ).resolves.toEqual(announcement);
        expect(repository.createAnnouncement).toHaveBeenCalledWith(
          'g1',
          'u-petra',
          input,
          pragueMidnight,
          expect.any(Function),
        );
        expect(notifications.notify).toHaveBeenCalledWith({
          type: 'group-announcement',
          announcementId: 'an1',
        });
      });

      it('a member who is not an admin gets 403 and nothing is written', async () => {
        const { repository, service } = asAdmin();
        repository.isActiveAdmin.mockResolvedValue(false);

        await expect(
          service.sendAnnouncement('g1', 'u-jakub', input, now),
        ).rejects.toBeInstanceOf(ForbiddenException);
        expect(repository.createAnnouncement).not.toHaveBeenCalled();
      });

      it('a deactivated group is 409 GROUP_INACTIVE', async () => {
        const { repository, service } = asAdmin();
        repository.findGroupById.mockResolvedValue({
          ...aGroup('g1'),
          status: 'inactive',
        });

        await expect(
          service.sendAnnouncement('g1', 'u-petra', input, now),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(repository.createAnnouncement).not.toHaveBeenCalled();
      });

      it('an unknown group is 404', async () => {
        const { repository, service } = asAdmin();
        repository.findGroupById.mockResolvedValue(null);

        await expect(
          service.sendAnnouncement('nope', 'u-petra', input, now),
        ).rejects.toBeInstanceOf(NotFoundException);
      });

      it('the eleventh of the day is 429 ANNOUNCEMENT_LIMIT and no e-mail goes out', async () => {
        const { repository, notifications, service } = asAdmin();
        repository.createAnnouncement.mockImplementation(
          async (_g, _u, _i, _since, decide) => {
            const decision = decide({ groupStatus: 'active', sentToday: 10 });
            if (!decision.ok) return decision;
            return { ok: true, announcement };
          },
        );

        const error = await service
          .sendAnnouncement('g1', 'u-petra', input, now)
          .catch((e: unknown) => e);
        expect(error).toBeInstanceOf(HttpException);
        expect((error as HttpException).getStatus()).toBe(429);
        expect((error as HttpException).getResponse()).toMatchObject({
          code: 'ANNOUNCEMENT_LIMIT',
        });
        expect(notifications.notify).not.toHaveBeenCalled();
      });

      it('deactivated under the lock in the meantime is 409 GROUP_INACTIVE', async () => {
        const { repository, service } = asAdmin();
        repository.createAnnouncement.mockImplementation(
          async (_g, _u, _i, _since, decide) => {
            const decision = decide({ groupStatus: 'inactive', sentToday: 0 });
            if (!decision.ok) return decision;
            return { ok: true, announcement };
          },
        );

        await expect(
          service.sendAnnouncement('g1', 'u-petra', input, now),
        ).rejects.toBeInstanceOf(ConflictException);
      });
    });
  });

  describe('setGroupImage (#77)', () => {
    // a real 4×4 PNG: the service resizes it with sharp
    let PNG: Uint8Array;
    beforeAll(async () => {
      PNG = new Uint8Array(
        await sharp({
          create: { width: 4, height: 4, channels: 3, background: '#00ff00' },
        })
          .png()
          .toBuffer(),
      );
    });
    const admin = (): ReturnType<typeof setup> => {
      const context = setup();
      context.repository.findGroupById.mockResolvedValue(aGroup('g1'));
      context.repository.isActiveAdmin.mockResolvedValue(true);
      context.repository.replaceImage.mockResolvedValue('ok');
      return context;
    };

    it('an admin uploads a PNG: it is stored as WebP with a small variant', async () => {
      const { repository, service } = admin();

      await service.setGroupImage('g1', 'u-petra', PNG);

      expect(repository.isActiveAdmin).toHaveBeenCalledWith('g1', 'u-petra');
      expect(repository.replaceImage).toHaveBeenCalledWith('g1', {
        contentType: 'image/webp',
        data: expect.any(Uint8Array),
        small: expect.any(Uint8Array),
      });
    });

    it('null removes the photo', async () => {
      const { repository, service } = admin();

      await service.setGroupImage('g1', 'u-petra', null);

      expect(repository.replaceImage).toHaveBeenCalledWith('g1', null);
    });

    it('anyone but an admin gets 403 and nothing is stored', async () => {
      const { repository, service } = admin();
      repository.isActiveAdmin.mockResolvedValue(false);

      await expect(
        service.setGroupImage('g1', 'u-cizi', PNG),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        service.setGroupImage('g1', 'u-cizi', null),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(repository.replaceImage).not.toHaveBeenCalled();
    });

    it('a file that is not JPEG, PNG or WebP is 400 with a Czech reason', async () => {
      const { repository, service } = admin();

      const error = (await service
        .setGroupImage('g1', 'u-petra', new TextEncoder().encode('GIF89a'))
        .catch((e: unknown) => e)) as BadRequestException;

      expect(error).toBeInstanceOf(BadRequestException);
      expect(JSON.stringify(error.getResponse())).toContain(
        'Nahraj obrázek ve formátu JPEG, PNG nebo WebP.',
      );
      expect(repository.replaceImage).not.toHaveBeenCalled();
    });

    it('a deactivated group is 409, before and under the lock', async () => {
      const before = admin();
      before.repository.findGroupById.mockResolvedValue({
        ...aGroup('g1'),
        status: 'inactive',
      });
      await expect(
        before.service.setGroupImage('g1', 'u-petra', PNG),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(before.repository.replaceImage).not.toHaveBeenCalled();

      const meanwhile = admin();
      meanwhile.repository.replaceImage.mockResolvedValue('inactive');
      await expect(
        meanwhile.service.setGroupImage('g1', 'u-petra', PNG),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('an unknown group is 404', async () => {
      const { repository, service } = admin();
      repository.findGroupById.mockResolvedValue(null);

      await expect(
        service.setGroupImage('nope', 'u-petra', PNG),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});

describe('GroupsService „Podobné skupiny“ (#361)', () => {
  it('asks the repository and a visitor gets no membership', async () => {
    const { repository, service } = setup();
    repository.findSimilarGroups.mockResolvedValue([aGroup('g2')]);

    await expect(service.getSimilarGroups('g1', null)).resolves.toEqual([
      aGroup('g2'),
    ]);
    expect(repository.findSimilarGroups).toHaveBeenCalledWith('g1');
    expect(repository.findViewerMemberships).not.toHaveBeenCalled();
  });

  it('a signed-in viewer gets their own membership on each, in one query', async () => {
    const { repository, service } = setup();
    repository.findSimilarGroups.mockResolvedValue([
      aGroup('g2'),
      aGroup('g3'),
    ]);
    repository.findViewerMemberships.mockResolvedValue(
      new Map([['g2', { role: 'member', status: 'active' }]]),
    );

    const groups = await service.getSimilarGroups('g1', 'u9');

    expect(groups.map((group) => group.viewerMembership)).toEqual([
      { role: 'member', status: 'active' },
      null,
    ]);
    expect(repository.findViewerMemberships).toHaveBeenCalledWith(
      ['g2', 'g3'],
      'u9',
    );
  });

  it('nothing similar is an empty list, an unknown group is 404', async () => {
    const { repository, service } = setup();
    repository.findSimilarGroups.mockResolvedValueOnce([]);
    await expect(service.getSimilarGroups('g1', 'u9')).resolves.toEqual([]);
    expect(repository.findViewerMemberships).not.toHaveBeenCalled();

    repository.findSimilarGroups.mockResolvedValueOnce(null);
    await expect(service.getSimilarGroups('nope')).rejects.toThrow(
      NotFoundException,
    );
  });
});
