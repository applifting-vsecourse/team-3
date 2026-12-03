import type { Prisma } from '@/generated/prisma/client';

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
 * it, or are an active admin of its group (the same as `canManageEvent`). Any
 * application, in whatever state: whoever applied once stays known by the full
 * name, also after withdrawing, being rejected or removed, and after the event
 * (the organizer saw the name when deciding; „Uvolnilo se místo“ names them).
 */
export function applicantsToManagedEventsWhere(
  viewerId: string,
  ids: string[],
): Prisma.ParticipationWhereInput {
  return {
    userId: { in: ids },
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

/*
 * The other way round (review #601): to which of `viewerIds` is the person close? An e-mail or
 * upozornění about one person goes to several people (a group's admins); three queries for all
 * of them instead of three for each.
 */

const activeAdminAmong = (viewerIds: string[]) => ({
  userId: { in: viewerIds },
  role: 'admin' as const,
  status: 'active' as const,
});

/** Accepted friendships between the person and any of `viewerIds`. */
export function friendsOfPersonWhere(
  personId: string,
  viewerIds: string[],
): Prisma.FriendshipWhereInput {
  return friendsAmongWhere(personId, viewerIds);
}

/** The person's applications to events that any of `viewerIds` manages. */
export function applicationsToEventsManagedByWhere(
  personId: string,
  viewerIds: string[],
): Prisma.ParticipationWhereInput {
  return {
    userId: personId,
    event: {
      OR: [
        { organizerUserId: { in: viewerIds } },
        { group: { members: { some: activeAdminAmong(viewerIds) } } },
      ],
    },
  };
}

/** The person's memberships and requests in groups that any of `viewerIds` is an admin of. */
export function membershipsInGroupsAdministeredByWhere(
  personId: string,
  viewerIds: string[],
): Prisma.GroupMemberWhereInput {
  return {
    userId: personId,
    status: { in: [...CLOSE_MEMBER_STATUSES] },
    group: { members: { some: activeAdminAmong(viewerIds) } },
  };
}

/** Which of `viewerIds` are the group's active admins, for the selects above. */
export const adminsAmongSelect = (viewerIds: string[]) => ({
  members: { where: activeAdminAmong(viewerIds), select: { userId: true } },
});
