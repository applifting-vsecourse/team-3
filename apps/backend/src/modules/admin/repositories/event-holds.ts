import type { Prisma } from '@/generated/prisma/client';

/** The reason a blocked organizer's event carries in the history and in „Správa“. */
export const BLOCKED_ORGANIZER_REASON = 'Organizátor je zablokovaný:';

/** An intervention that still keeps an event hidden: its id and the reason its events carry. */
export type Hold = { id: string; reason: string };

/**
 * Two interventions can hide an event of a group: the group's deactivation (`hide_group`) and
 * its organizer's block („Jen deaktivovat“, `block_user`). Each hides only published events, so
 * an event has the `hide_event` of whichever came first. When that one is reverted while the
 * other still holds, the event must not be published (review #706): its `hide_event` moves
 * under the other (`parentId`), with that one's reason, and comes back with it.
 *
 * Locks: the group before the user, in moderation (unblocking locks the groups of its events
 * first, restoring a group locks the organizers after the group), so that the one restoring
 * second reads what the first wrote. Deleting an account goes the other way (its user, then
 * the active groups it runs); why the two never meet is in docs/adr/0002-zamek-skupiny.md.
 */

/** Share locks on the groups, in id order. */
export const lockGroups = async (
  tx: Prisma.TransactionClient,
  groupIds: (string | null)[],
): Promise<void> => {
  for (const id of uniqueSorted(groupIds)) {
    await tx.$executeRaw`SELECT 1 FROM "group" WHERE "id" = ${id} FOR SHARE`;
  }
};

/** Share locks on the users, in id order. */
export const lockUsers = async (
  tx: Prisma.TransactionClient,
  userIds: string[],
): Promise<void> => {
  for (const id of uniqueSorted(userIds)) {
    await tx.$executeRaw`SELECT 1 FROM "user" WHERE "id" = ${id} FOR SHARE`;
  }
};

/** The events' own locks, in id order; after the group and the user (docs/adr/0001-zamek-akce.md). */
export const lockEvents = async (
  tx: Prisma.TransactionClient,
  eventIds: string[],
): Promise<void> => {
  for (const id of uniqueSorted(eventIds)) {
    await tx.$executeRaw`SELECT 1 FROM "event" WHERE "id" = ${id} FOR UPDATE`;
  }
};

/** The deactivation of each event's group that still holds, by event. */
export const groupHolds = async (
  tx: Prisma.TransactionClient,
  events: { id: string; groupId: string | null }[],
): Promise<Map<string, Hold>> => {
  const groupIds = uniqueSorted(events.map(({ groupId }) => groupId));
  if (groupIds.length === 0) return new Map();
  const holds = await tx.moderationAction.findMany({
    where: {
      type: 'hide_group',
      targetType: 'group',
      targetId: { in: groupIds },
      revertedAt: null,
    },
    select: { id: true, targetId: true, reason: true },
  });
  const byGroup = new Map(holds.map((hold) => [hold.targetId, hold]));
  return byEvent(events, ({ groupId }) =>
    groupId ? byGroup.get(groupId) : undefined,
  );
};

/** The block of each event's organizer that still holds, by event, with its events' reason. */
export const blockHolds = async (
  tx: Prisma.TransactionClient,
  events: { id: string; organizerUserId: string }[],
): Promise<Map<string, Hold>> => {
  const userIds = uniqueSorted(events.map((event) => event.organizerUserId));
  if (userIds.length === 0) return new Map();
  const blocks = await tx.moderationAction.findMany({
    where: {
      type: 'block_user',
      targetType: 'user',
      targetId: { in: userIds },
      revertedAt: null,
    },
    select: { id: true, targetId: true, reason: true },
  });
  const byUser = new Map(
    blocks.map((block) => [
      block.targetId,
      { id: block.id, reason: `${BLOCKED_ORGANIZER_REASON} ${block.reason}` },
    ]),
  );
  return byEvent(events, (event) => byUser.get(event.organizerUserId));
};

/**
 * Brings back the events whose `hide_event`s these are: those no other intervention holds are
 * published (if still hidden) and their `hide_event` marked reverted; the others' `hide_event`
 * moves under the one that holds them.
 */
export const restoreUnlessHeld = async (
  tx: Prisma.TransactionClient,
  hidden: { id: string; targetId: string }[],
  holds: Map<string, Hold>,
  adminId: string,
  now: Date,
): Promise<void> => {
  const free = hidden.filter(({ targetId }) => !holds.has(targetId));
  if (free.length > 0) {
    await lockEvents(
      tx,
      free.map(({ targetId }) => targetId),
    );
    await tx.event.updateMany({
      where: {
        id: { in: free.map(({ targetId }) => targetId) },
        status: 'hidden',
      },
      data: { status: 'published' },
    });
    await tx.moderationAction.updateMany({
      where: { id: { in: free.map(({ id }) => id) } },
      data: { revertedAt: now, revertedById: adminId },
    });
  }
  for (const { id, targetId } of hidden) {
    const hold = holds.get(targetId);
    if (!hold) continue;
    await tx.moderationAction.update({
      where: { id },
      data: { parentId: hold.id, reason: hold.reason },
    });
  }
};

const uniqueSorted = (ids: (string | null)[]): string[] =>
  [...new Set(ids.filter((id): id is string => id !== null))].sort();

const byEvent = <T extends { id: string }>(
  events: T[],
  holdOf: (event: T) => Hold | undefined,
): Map<string, Hold> => {
  const holds = new Map<string, Hold>();
  for (const event of events) {
    const hold = holdOf(event);
    if (hold) holds.set(event.id, hold);
  }
  return holds;
};
