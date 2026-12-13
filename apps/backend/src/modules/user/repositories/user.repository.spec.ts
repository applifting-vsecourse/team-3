import { PrismaService } from '@/core/prisma/prisma.service';
import { eventOverWhere } from '@/modules/event/domain/event-over';
import { notBlockedInGroupWhere } from '@/modules/event/repositories/blocked-group-where';
import { sharedEventsWhere } from '@/modules/partner/domain/partner-suggestions';
import { Config } from '@/shared/config/config.service';
import { mockDeep } from 'jest-mock-extended';
import { UserRepository } from './user.repository';

describe('public profile database predicates (#179)', () => {
  const prisma = mockDeep<PrismaService>();
  const repository = new UserRepository(prisma, {
    premiumEnabled: true,
  } as Config);
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.participantRating.findMany.mockResolvedValue([]);
    prisma.rating.findMany.mockResolvedValue([]);
    prisma.event.findMany.mockResolvedValue([]);
  });
  it('counts past events together by the Najdi parťáka rule, nothing about which (#608)', async () => {
    prisma.participation.count.mockResolvedValue(2);
    const now = new Date('2026-12-05T10:00:00.000Z');

    expect(await repository.sharedEventsCount('viewer', 'petra', now)).toBe(2);
    expect(prisma.participation.count).toHaveBeenCalledWith({
      where: sharedEventsWhere('viewer', ['petra'], now),
    });
  });
  it('does not fetch private user account fields or expose deleted/blocked profiles', async () => {
    await repository.getPublicUser('user');
    const query = prisma.user.findFirst.mock.calls[0]![0]!;
    expect(query.where).toEqual({
      id: 'user',
      deletedAt: null,
      blockedAt: null,
    });
    for (const field of [
      'email',
      'accounts',
      'sessions',
      'homeLocality',
      'groupMemberships',
      'participations',
    ])
      expect(query.select).not.toHaveProperty(field);
  });
  it('queries only the subject personal public event history and visible past ratings', async () => {
    const now = new Date('2026-11-06T12:00:00Z');
    await repository.details('user', now);
    expect(prisma.event.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organizerUserId: 'user',
          groupId: null,
          visibility: 'public',
          status: 'published',
          ...eventOverWhere(now),
        },
      }),
    );
    expect(prisma.rating.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          deletedAt: null,
          event: {
            organizerUserId: 'user',
            groupId: null,
            status: 'published',
            OR: expect.any(Array),
          },
        },
      }),
    );
    expect(prisma.participantRating.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          participantId: 'user',
          deletedAt: null,
          event: { status: 'published', OR: expect.any(Array) },
        },
      }),
    );
  });
  it('counts approved participants without fetching their identities or pending requests', async () => {
    await repository.details('user', new Date('2026-11-06T12:00:00Z'));
    const query = prisma.event.findMany.mock.calls[0]![0]!;
    expect(query.select).not.toHaveProperty('participations');
    expect(query.select).toMatchObject({
      _count: { select: { participations: { where: { status: 'approved' } } } },
    });
  });

  // B-014, #64
  it('counts as the organizer only for a pending or approved application to an event the viewer organizes', async () => {
    prisma.participation.findFirst.mockResolvedValue(null);
    await expect(repository.isOrganizerFor('viewer', 'person')).resolves.toBe(
      false,
    );
    expect(prisma.participation.findFirst).toHaveBeenCalledWith({
      where: {
        userId: 'person',
        status: { in: ['pending', 'approved'] },
        event: { organizerUserId: 'viewer' },
      },
      select: { id: true },
    });
    prisma.participation.findFirst.mockResolvedValue({ id: 'p' } as never);
    await expect(repository.isOrganizerFor('viewer', 'person')).resolves.toBe(
      true,
    );
  });

  it('lists as visited only public, finished events with an approved place, organized by someone else', async () => {
    const now = new Date('2026-11-06T12:00:00Z');
    await repository.attendedEvents('person', now);
    const query = prisma.event.findMany.mock.calls[0]![0]!;
    expect(query.where).toEqual({
      participations: { some: { userId: 'person', status: 'approved' } },
      organizerUserId: { not: 'person' },
      visibility: 'public',
      status: 'published',
      ...eventOverWhere(now),
    });
    expect(query.take).toBe(10);
    expect(query.select).not.toHaveProperty('participations');
  });

  it('visited events leave out a group that blocked the viewer, in the query (#63, review #610)', async () => {
    prisma.event.findMany.mockResolvedValue([]);

    const now = new Date('2026-11-06T12:00:00Z');
    prisma.event.findMany.mockClear();
    await repository.attendedEvents('person', now, 'jakub');
    const query = prisma.event.findMany.mock.calls[0]![0]!;
    expect(query.where).toMatchObject({
      AND: [notBlockedInGroupWhere('jakub')],
    });
    expect(query.take).toBe(10);
  });

  it('eventsHiddenFrom: the events of a group that blocked the viewer, not their own (#63)', async () => {
    prisma.event.findMany.mockClear();
    prisma.event.findMany.mockResolvedValue([{ id: 'e1' }] as never);

    await expect(
      repository.eventsHiddenFrom('jakub', ['e1', 'e2']),
    ).resolves.toEqual(new Set(['e1']));
    expect(prisma.event.findMany.mock.calls[0]![0]).toEqual({
      where: {
        id: { in: ['e1', 'e2'] },
        organizerUserId: { not: 'jakub' },
        group: { members: { some: { userId: 'jakub', status: 'blocked' } } },
      },
      select: { id: true },
    });
  });

  it('eventsHiddenFrom without events asks nothing', async () => {
    prisma.event.findMany.mockClear();
    await expect(repository.eventsHiddenFrom('jakub', [])).resolves.toEqual(
      new Set(),
    );
    expect(prisma.event.findMany).not.toHaveBeenCalled();
  });
});
