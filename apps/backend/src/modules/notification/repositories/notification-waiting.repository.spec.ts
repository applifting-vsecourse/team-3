import { PrismaService } from '@/core/prisma/prisma.service';
import { mockDeep, type DeepMockProxy } from 'jest-mock-extended';
import {
  NotificationWaitingRepository,
  WAITING_CANDIDATE_LIMIT,
} from './notification-waiting.repository';

const now = new Date('2026-11-21T10:00:00.000Z');
const createdAt = new Date('2026-11-21T09:00:00.000Z');

const setup = (): {
  prisma: DeepMockProxy<PrismaService>;
  repository: NotificationWaitingRepository;
} => {
  const prisma = mockDeep<PrismaService>();
  prisma.user.findMany.mockResolvedValue([]);
  return { prisma, repository: new NotificationWaitingRepository(prisma) };
};

const row = (
  id: string,
  type: string,
  targetId: string,
  actorId: string | null,
): Record<string, unknown> => ({
  id,
  type,
  targetId,
  actorId,
  text: `${type} ${targetId}`,
  createdAt,
  readAt: null,
});

const free = {
  startsAt: new Date('2026-11-28T10:00:00.000Z'),
  maxParticipants: 8,
  offAppCount: 1,
  _count: { participations: 6 },
};

describe('NotificationWaitingRepository (N13, #596)', () => {
  it('looks only at the user’s own actionable upozornění, the newest 200', async () => {
    const { prisma, repository } = setup();
    prisma.notification.findMany.mockResolvedValue([]);

    await expect(repository.findWaiting('u1', now)).resolves.toEqual([]);

    expect(prisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId: 'u1',
          type: {
            in: [
              'request_received',
              'group_join_request',
              'friend_request',
              'friend_invite_joined_request',
              'place_freed',
            ],
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: WAITING_CANDIDATE_LIMIT,
      }),
    );
    // nothing to check against: no request is looked up
    expect(prisma.participation.findMany).not.toHaveBeenCalled();
    expect(prisma.friendship.findMany).not.toHaveBeenCalled();
  });

  it('keeps those whose request is still open, without the asker’s id', async () => {
    const { prisma, repository } = setup();
    prisma.notification.findMany.mockResolvedValue([
      row('n5', 'request_received', 'e1', 'jana'),
      row('n4', 'request_received', 'e1', 'petr'),
      row('n3', 'group_join_request', 'g1', 'jana'),
      row('n2', 'friend_request', 'petr', null),
      row('n1', 'place_freed', 'e2', null),
    ] as never);
    // Petr's request was decided on the event's page meanwhile; the group's too
    prisma.participation.findMany.mockResolvedValue([
      { eventId: 'e1', userId: 'jana' },
    ] as never);
    prisma.groupMember.findMany.mockResolvedValue([]);
    prisma.friendship.findMany.mockResolvedValue([
      { requesterId: 'petr' },
    ] as never);
    prisma.eventWaitlist.findMany.mockResolvedValue([
      { eventId: 'e2', event: free },
    ] as never);

    const waiting = await repository.findWaiting('u1', now);

    expect(waiting.map((item) => item.id)).toEqual(['n5', 'n2', 'n1']);
    expect(waiting[0]).not.toHaveProperty('actorId');
  });

  it('says what the row’s buttons decide and who asked, by name; a freed place has no buttons', async () => {
    const { prisma, repository } = setup();
    prisma.notification.findMany.mockResolvedValue([
      row('n4', 'request_received', 'e1', 'jana'),
      row('n3', 'group_join_request', 'g1', 'jana'),
      row('n2', 'friend_invite_joined_request', 'petr', null),
      row('n1', 'place_freed', 'e2', null),
    ] as never);
    prisma.participation.findMany.mockResolvedValue([
      { eventId: 'e1', userId: 'jana' },
    ] as never);
    prisma.groupMember.findMany.mockResolvedValue([
      { groupId: 'g1', userId: 'jana' },
    ] as never);
    prisma.friendship.findMany.mockResolvedValue([
      { requesterId: 'petr' },
    ] as never);
    prisma.eventWaitlist.findMany.mockResolvedValue([
      { eventId: 'e2', event: free },
    ] as never);
    const jana = { id: 'jana', nickname: 'Jana N.', name: 'Jana Nováková' };
    const petr = { id: 'petr', nickname: 'Petr M.', name: 'Petr Malý' };
    prisma.user.findMany.mockResolvedValue([jana, petr] as never);
    // the group doesn't recruit now (#606)
    prisma.group.findMany.mockResolvedValue([{ id: 'g1' }] as never);

    const waiting = await repository.findWaiting('u1', now);

    expect(waiting.map((item) => item.decision)).toEqual([
      {
        kind: 'event',
        targetId: 'e1',
        userId: 'jana',
        person: jana,
        recruitingPaused: false,
      },
      {
        kind: 'group',
        targetId: 'g1',
        userId: 'jana',
        person: jana,
        recruitingPaused: true,
      },
      {
        kind: 'friend',
        targetId: 'petr',
        userId: 'petr',
        person: petr,
        recruitingPaused: false,
      },
      null,
    ]);
    // each asker looked up once
    expect(prisma.user.findMany).toHaveBeenCalledWith({
      where: { id: { in: ['jana', 'petr'] } },
      select: { id: true, nickname: true, name: true },
    });
    expect(prisma.group.findMany).toHaveBeenCalledWith({
      where: { id: { in: ['g1'] }, recruitingPaused: true },
      select: { id: true },
    });
  });

  it('for the bell only counts: no asker and no paused group looked up (review #705)', async () => {
    const { prisma, repository } = setup();
    prisma.notification.findMany.mockResolvedValue([
      row('n4', 'request_received', 'e1', 'jana'),
      row('n3', 'group_join_request', 'g1', 'jana'),
    ] as never);
    prisma.participation.findMany.mockResolvedValue([
      { eventId: 'e1', userId: 'jana' },
    ] as never);
    prisma.groupMember.findMany.mockResolvedValue([
      { groupId: 'g1', userId: 'jana' },
    ] as never);

    const waiting = await repository.findWaiting('u1', now, {
      withDecisions: false,
    });

    expect(waiting.map((item) => [item.id, item.decision])).toEqual([
      ['n4', null],
      ['n3', null],
    ]);
    expect(prisma.user.findMany).not.toHaveBeenCalled();
    expect(prisma.group.findMany).not.toHaveBeenCalled();
  });

  it('asks only about pending requests, of upcoming events and active groups, to the user', async () => {
    const { prisma, repository } = setup();
    prisma.notification.findMany.mockResolvedValue([
      row('n4', 'request_received', 'e1', 'jana'),
      row('n3', 'group_join_request', 'g1', 'jana'),
      row('n2', 'friend_invite_joined_request', 'petr', null),
      row('n1', 'place_freed', 'e2', null),
    ] as never);
    prisma.participation.findMany.mockResolvedValue([]);
    prisma.groupMember.findMany.mockResolvedValue([]);
    prisma.friendship.findMany.mockResolvedValue([]);
    prisma.eventWaitlist.findMany.mockResolvedValue([]);

    await repository.findWaiting('u1', now);

    expect(prisma.participation.findMany).toHaveBeenCalledWith({
      where: {
        status: 'pending',
        eventId: { in: ['e1'] },
        userId: { in: ['jana'] },
        event: {
          status: 'published',
          startsAt: { gt: now },
          // a group's event waits for its admins too (QA-A330)
          OR: [
            { organizerUserId: 'u1' },
            {
              group: {
                members: {
                  some: { userId: 'u1', role: 'admin', status: 'active' },
                },
              },
            },
          ],
        },
        user: { blockedAt: null },
      },
      select: { eventId: true, userId: true },
    });
    expect(prisma.groupMember.findMany).toHaveBeenCalledWith({
      where: {
        status: 'pending',
        groupId: { in: ['g1'] },
        userId: { in: ['jana'] },
        group: {
          status: 'active',
          members: { some: { userId: 'u1', role: 'admin', status: 'active' } },
        },
        user: { blockedAt: null },
      },
      select: { groupId: true, userId: true },
    });
    expect(prisma.friendship.findMany).toHaveBeenCalledWith({
      where: {
        status: 'pending',
        addresseeId: 'u1',
        requesterId: { in: ['petr'] },
        requester: { blockedAt: null },
      },
      select: { requesterId: true },
    });
    expect(prisma.eventWaitlist.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId: 'u1',
          eventId: { in: ['e2'] },
          event: { status: 'published', startsAt: { gt: now } },
        },
      }),
    );
  });

  it('a freed place no longer waits once the event is full again (review)', async () => {
    const { prisma, repository } = setup();
    prisma.notification.findMany.mockResolvedValue([
      row('n2', 'place_freed', 'e2', null),
      row('n1', 'place_freed', 'e3', null),
    ] as never);
    prisma.eventWaitlist.findMany.mockResolvedValue([
      // 7 approved + 1 off the app of 8
      { eventId: 'e2', event: { ...free, _count: { participations: 7 } } },
      { eventId: 'e3', event: { ...free, maxParticipants: null } },
    ] as never);

    const waiting = await repository.findWaiting('u1', now);

    expect(waiting.map((item) => item.id)).toEqual(['n1']);
  });

  it('a request sent twice waits once, as the newest upozornění (review)', async () => {
    const { prisma, repository } = setup();
    prisma.notification.findMany.mockResolvedValue([
      row('n2', 'request_received', 'e1', 'jana'),
      row('n1', 'request_received', 'e1', 'jana'),
    ] as never);
    prisma.participation.findMany.mockResolvedValue([
      { eventId: 'e1', userId: 'jana' },
    ] as never);

    const waiting = await repository.findWaiting('u1', now);

    expect(waiting.map((item) => item.id)).toEqual(['n2']);
  });
});
