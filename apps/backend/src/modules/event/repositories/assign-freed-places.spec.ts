import { PrismaService } from '@/core/prisma/prisma.service';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { assignFreedPlaces } from './assign-freed-places';

const now = new Date('2026-11-19T10:00:00.000Z');

/** A full-but-`free` event with `waiting` people, the longest waiting first. */
const setup = (
  waiting: string[],
  {
    free = 1,
    event = {},
    participations = [],
    memberships = [],
  }: {
    free?: number;
    event?: Record<string, unknown>;
    participations?: { userId: string; status: string }[];
    memberships?: { userId: string; status: string; role?: string }[];
  } = {},
): DeepMockProxy<PrismaService> => {
  const tx = mockDeep<PrismaService>();
  tx.event.findUnique.mockResolvedValue({
    status: 'published',
    startsAt: new Date('2026-11-25T17:00:00.000Z'),
    approvalMode: 'open',
    maxParticipants: 6,
    offAppCount: 0,
    visibility: 'public',
    groupId: null,
    organizerUserId: 'u-petra',
    ...event,
  } as never);
  tx.participation.count.mockResolvedValue(6 - free);
  tx.participation.findMany.mockResolvedValue(participations as never);
  tx.groupMember.findMany.mockResolvedValue(memberships as never);
  tx.eventWaitlist.findMany.mockResolvedValue(
    waiting.map((userId) => ({ userId })) as never,
  );
  tx.eventWaitlist.deleteMany.mockResolvedValue({ count: 1 });
  return tx;
};

describe('assignFreedPlaces (#79)', () => {
  it('gives the place to who waits longest and takes them off the waitlist', async () => {
    const tx = setup(['u1', 'u2']);

    await expect(assignFreedPlaces(tx, 'e1', now)).resolves.toEqual(['u1']);

    expect(tx.eventWaitlist.findMany).toHaveBeenCalledWith({
      where: { eventId: 'e1', user: { blockedAt: null, deletedAt: null } },
      select: { userId: true },
      orderBy: [{ createdAt: 'asc' }, { userId: 'asc' }],
    });
    const place = { status: 'approved', approvedAt: now, message: null };
    expect(tx.participation.upsert.mock.calls).toEqual([
      [
        {
          where: { eventId_userId: { eventId: 'e1', userId: 'u1' } },
          create: { eventId: 'e1', userId: 'u1', ...place },
          update: place,
        },
      ],
    ]);
    expect(tx.eventWaitlist.deleteMany.mock.calls).toEqual([
      [{ where: { eventId: 'e1', userId: 'u1' } }],
    ]);
  });

  it('skips who manages the event since they began to wait', async () => {
    const tx = setup(['u-petra', 'u1', 'u2'], {
      event: { groupId: 'g1' },
      memberships: [
        { userId: 'u1', status: 'active', role: 'admin' },
        { userId: 'u2', status: 'active', role: 'member' },
      ],
    });

    await expect(assignFreedPlaces(tx, 'e1', now)).resolves.toEqual(['u2']);
  });

  it('as many places as were freed, in the order they wait', async () => {
    const tx = setup(['u1', 'u2', 'u3'], { free: 2 });

    await expect(assignFreedPlaces(tx, 'e1', now)).resolves.toEqual([
      'u1',
      'u2',
    ]);
  });

  it('without a maximum everyone waiting gets one', async () => {
    const tx = setup(['u1', 'u2', 'u3'], { event: { maxParticipants: null } });

    await expect(assignFreedPlaces(tx, 'e1', now)).resolves.toHaveLength(3);
  });

  it('on a members-only event skips who isn’t in the group', async () => {
    const tx = setup(['u-left', 'u-asked', 'u-member'], {
      event: { visibility: 'members', groupId: 'g1' },
      memberships: [
        { userId: 'u-asked', status: 'pending' },
        { userId: 'u-member', status: 'active' },
      ],
    });

    await expect(assignFreedPlaces(tx, 'e1', now)).resolves.toEqual([
      'u-member',
    ]);
  });

  it('on a public event of a group skips only who the group blocked', async () => {
    const tx = setup(['u-blocked', 'u-stranger'], {
      event: { groupId: 'g1' },
      memberships: [{ userId: 'u-blocked', status: 'blocked' }],
    });

    await expect(assignFreedPlaces(tx, 'e1', now)).resolves.toEqual([
      'u-stranger',
    ]);
  });

  it('who stopped waiting at this very moment gets nothing, the next one does', async () => {
    const tx = setup(['u-gone', 'u2']);
    tx.eventWaitlist.deleteMany.mockResolvedValueOnce({ count: 0 });

    await expect(assignFreedPlaces(tx, 'e1', now)).resolves.toEqual(['u2']);
    expect(tx.participation.upsert).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['with approval', { approvalMode: 'approval' }],
    ['less than a day ahead', { startsAt: new Date('2026-11-20T09:59:59Z') }],
  ])('an event %s: nothing is read or written', async (_case, event) => {
    const tx = setup(['u1'], { event });

    await expect(assignFreedPlaces(tx, 'e1', now)).resolves.toEqual([]);
    expect(tx.eventWaitlist.findMany).not.toHaveBeenCalled();
    expect(tx.participation.upsert).not.toHaveBeenCalled();
  });

  it('a cancelled event gives nobody a place', async () => {
    const tx = setup(['u1'], { event: { status: 'cancelled' } });

    await expect(assignFreedPlaces(tx, 'e1', now)).resolves.toEqual([]);
    expect(tx.participation.upsert).not.toHaveBeenCalled();
  });
});
