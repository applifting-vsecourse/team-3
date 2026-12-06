import { Prisma } from '@/generated/prisma/client';

/**
 * Prisma `where` that leaves out the events of every group that blocked the
 * viewer (#63): a blocked user sees none of the group's events, public ones
 * included (team decision 4. 12.). Events without a group stay, and so do
 * the viewer's own, as the detail lets an organizer see their event anyway.
 * Its own AND item wherever it goes, so no filter loosens it. `groupId: null`
 * is spelled out: a bare `none` over a missing group would leave those out
 * too. A pure function so it can be tested without a database (CI has none).
 */
export const notBlockedInGroupWhere = (
  viewerId: string,
): Prisma.EventWhereInput => ({
  OR: [
    { groupId: null },
    { organizerUserId: viewerId },
    {
      group: {
        members: { none: { userId: viewerId, status: 'blocked' } },
      },
    },
  ],
});
