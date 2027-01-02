import type { Prisma } from '@/generated/prisma/client';

export type FriendshipRow = Pick<
  Prisma.FriendshipCreateManyInput,
  'requesterId' | 'addresseeId' | 'pairKey' | 'status'
>;

type Rows = {
  groupMembers: Prisma.GroupMemberCreateManyInput[];
  events: Prisma.EventCreateManyInput[];
  participations: Prisma.ParticipationCreateManyInput[];
  friendships: FriendshipRow[];
};

/**
 * Who sees whose full name, from the seed's own rows: the rules of the `person` module
 * (`close-people-where.ts`), which needs a database. A friend, whoever applied to an event the
 * viewer manages, and a member or applicant of a group the viewer is an admin of.
 */
export function closePeople(
  rows: Rows,
): (viewerId: string, personId: string) => boolean {
  const close = new Set<string>();
  const add = (viewerId: string, personId: string): void => {
    close.add(`${viewerId} ${personId}`);
  };

  for (const { status, requesterId, addresseeId } of rows.friendships) {
    if (status !== 'accepted') continue;
    add(requesterId, addresseeId);
    add(addresseeId, requesterId);
  }

  const admins = new Map<string, string[]>();
  for (const { groupId, userId, role, status } of rows.groupMembers) {
    if (role !== 'admin' || status !== 'active') continue;
    admins.set(groupId, [...(admins.get(groupId) ?? []), userId]);
  }
  for (const { groupId, userId, status } of rows.groupMembers) {
    if (status === 'blocked') continue;
    admins.get(groupId)?.forEach((adminId) => add(adminId, userId));
  }

  const managers = new Map(
    rows.events.map((event) => [
      event.id,
      [
        event.organizerUserId,
        ...(event.groupId ? (admins.get(event.groupId) ?? []) : []),
      ],
    ]),
  );
  for (const { eventId, userId } of rows.participations) {
    managers.get(eventId)?.forEach((managerId) => add(managerId, userId));
  }

  return (viewerId, personId) => close.has(`${viewerId} ${personId}`);
}
