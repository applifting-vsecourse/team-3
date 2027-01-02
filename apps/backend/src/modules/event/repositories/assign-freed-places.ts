import type { Prisma } from '@/generated/prisma/client';
import { isOutsideGroup } from '@/modules/event/domain/participation';
import {
  assignsFreedPlaces,
  nextInLine,
  Waiter,
} from '@/modules/event/domain/waitlist';
import { rearmWaitlistWhenFull } from './rearm-waitlist';

/** An event where somebody's place was freed, and who got it from the waitlist. */
export type FreedPlace = { eventId: string; assigned: string[] };

/**
 * Gives the event's free places to who waits longest and returns their ids, in the order
 * they got them. Call it in the transaction that freed the place, with the event's row locked:
 * nobody can join in between, and two places freed at once go one after the other.
 *
 * The waiting people's memberships are read without a lock: a lock on a membership after the
 * event's would turn the order of docs/adr/0001-zamek-akce.md around. Somebody leaving the group
 * at this moment waits for this event's lock and then gives the new place up
 * (`withdrawFromMembersOnlyEvents`).
 */
export async function assignFreedPlaces(
  tx: Prisma.TransactionClient,
  eventId: string,
  now: Date,
): Promise<string[]> {
  const event = await tx.event.findUnique({
    where: { id: eventId },
    select: {
      status: true,
      startsAt: true,
      approvalMode: true,
      maxParticipants: true,
      offAppCount: true,
      visibility: true,
      groupId: true,
      organizerUserId: true,
    },
  });
  if (!event || !assignsFreedPlaces(event, now)) return [];
  const waitlist = await tx.eventWaitlist.findMany({
    // a blocked or deleted account can't come
    where: { eventId, user: { blockedAt: null, deletedAt: null } },
    select: { userId: true },
    // the id breaks ties of two in the same millisecond
    orderBy: [{ createdAt: 'asc' }, { userId: 'asc' }],
  });
  if (waitlist.length === 0) return [];
  const userIds = waitlist.map(({ userId }) => userId);
  const approvedBefore = await tx.participation.count({
    where: { eventId, status: 'approved' },
  });
  const participations = await tx.participation.findMany({
    where: { eventId, userId: { in: userIds } },
    select: { userId: true, status: true },
  });
  const memberships = event.groupId
    ? await tx.groupMember.findMany({
        where: { groupId: event.groupId, userId: { in: userIds } },
        select: { userId: true, status: true, role: true },
      })
    : [];
  const participationOf = new Map(
    participations.map(({ userId, status }) => [userId, status]),
  );
  const membershipOf = new Map(
    memberships.map(({ userId, status }) => [userId, status]),
  );
  // who manages the event doesn't wait (`decideWaitlist`), though they may have got the group
  // while they did
  const managerIds = new Set([
    event.organizerUserId,
    ...memberships
      .filter(({ status, role }) => status === 'active' && role === 'admin')
      .map(({ userId }) => userId),
  ]);
  const joinable = userIds.filter((userId) => !managerIds.has(userId));
  let waiting: Waiter[] = joinable.map((userId) => ({
    userId,
    existingStatus: participationOf.get(userId) ?? null,
    isOutsideGroup: isOutsideGroup(
      event,
      userId,
      membershipOf.get(userId) ?? null,
    ),
  }));

  const assigned: string[] = [];
  for (;;) {
    const next = nextInLine(
      {
        eventStatus: event.status,
        startsAt: event.startsAt,
        approvalMode: event.approvalMode,
        maxParticipants: event.maxParticipants,
        offAppCount: event.offAppCount,
        approvedCount: approvedBefore + assigned.length,
      },
      waiting,
      now,
    );
    if (!next) break;
    const { userId } = next;
    waiting = waiting.filter((waiter) => waiter.userId !== userId);
    // stopped waiting since the list was read: the place goes to the one after
    const { count } = await tx.eventWaitlist.deleteMany({
      where: { eventId, userId },
    });
    if (count === 0) continue;
    const place = {
      status: 'approved',
      approvedAt: now,
      message: null,
    } as const;
    await tx.participation.upsert({
      where: { eventId_userId: { eventId, userId } },
      create: { eventId, userId, ...place },
      update: place,
    });
    assigned.push(userId);
  }
  if (assigned.length > 0) await rearmWaitlistWhenFull(tx, eventId, now);
  return assigned;
}
