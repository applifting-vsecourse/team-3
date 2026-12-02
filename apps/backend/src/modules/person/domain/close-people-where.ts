import type { Prisma } from '@/generated/prisma/client';

/**
 * #346: an applicant whose application is waiting or approved shows the
 * organizer the full name, and keeps showing it after the event (the ratings
 * of participants come after it). A withdrawn, rejected or removed one doesn't.
 */
export const CLOSE_PARTICIPATION_STATUSES = ['pending', 'approved'] as const;

/** #346: a member, and who asks to become one (a closed group), not a blocked one. */
export const CLOSE_MEMBER_STATUSES = ['pending', 'active'] as const;

const activeAdminOf = (viewerId: string) => ({
  members: {
    some: {
      userId: viewerId,
      role: 'admin' as const,
      status: 'active' as const,
    },
  },
});

/** Accepted friendships between the viewer and any of `ids`. */
export function friendsAmongWhere(
  viewerId: string,
  ids: string[],
): Prisma.FriendshipWhereInput {
  return {
    status: 'accepted',
    OR: [
      { requesterId: viewerId, addresseeId: { in: ids } },
      { addresseeId: viewerId, requesterId: { in: ids } },
    ],
  };
}

/**
 * Applications of any of `ids` to an event the viewer manages: they organize
 * it, or are an active admin of its group (the same as `canManageEvent`).
 */
export function applicantsToManagedEventsWhere(
  viewerId: string,
  ids: string[],
): Prisma.ParticipationWhereInput {
  return {
    userId: { in: ids },
    status: { in: [...CLOSE_PARTICIPATION_STATUSES] },
    event: {
      OR: [{ organizerUserId: viewerId }, { group: activeAdminOf(viewerId) }],
    },
  };
}

/** Memberships of any of `ids` in a group the viewer is an active admin of. */
export function membersOfAdministeredGroupsWhere(
  viewerId: string,
  ids: string[],
): Prisma.GroupMemberWhereInput {
  return {
    userId: { in: ids },
    status: { in: [...CLOSE_MEMBER_STATUSES] },
    group: activeAdminOf(viewerId),
  };
}
