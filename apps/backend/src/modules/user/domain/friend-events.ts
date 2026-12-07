import type { Prisma } from '@/generated/prisma/client';
import { eventNotOverWhere } from '@/modules/event/domain/event-over';
import { notBlockedInGroupWhere } from '@/modules/event/repositories/blocked-group-where';

/** „Kam jde“ shows the nearest few (Figma B-07f, decided 18. 11.). */
export const FRIEND_UPCOMING_TAKE = 3;

/**
 * „Kam jde“ on a friend's profile (#307): the events that aren't over yet (#272) where the
 * person has an approved place or which they organize — and only those the viewer could see
 * themselves: public ones, and members-only ones of an active group the viewer is an active
 * member of. Never a link-only (`private`) event, nor one of someone else's group. Cancelled,
 * hidden and deleted events never, nor one of a group that blocked the viewer (#63). Each rule
 * is its own AND item, so none loosens another.
 */
export function friendUpcomingEventsWhere(
  personId: string,
  viewerId: string,
  now: Date,
): Prisma.EventWhereInput {
  return {
    AND: [
      upcomingWhere(now),
      goesToWhere(personId),
      {
        OR: [
          { visibility: 'public' },
          {
            visibility: 'members',
            group: {
              status: 'active',
              members: { some: { userId: viewerId, status: 'active' } },
            },
          },
        ],
      },
      notBlockedInGroupWhere(viewerId),
    ],
  };
}

/**
 * The blurred „Kam jde“ behind an invite (#554): the same events as a friend's „Kam jde“, but
 * only public ones — the visitor is nobody's member. Only counted, never sent.
 */
export function publicUpcomingEventsWhere(
  personId: string,
  now: Date,
): Prisma.EventWhereInput {
  return {
    AND: [upcomingWhere(now), goesToWhere(personId), { visibility: 'public' }],
  };
}

/** „Pořádá“ on a profile shows the nearest few, like „Kam jde“ (QA-A013). */
export const ORGANIZING_TAKE = 3;

/**
 * „Pořádá“ on anyone's profile (QA-A013, Luma „Hosting“, Meetup organizer page): the upcoming
 * public events the person organizes — already public on /akce and the map. Never a members-only
 * or link-only one, nor one of a group that blocked the viewer (#63).
 */
export function organizingEventsWhere(
  personId: string,
  viewerId: string | null,
  now: Date,
): Prisma.EventWhereInput {
  return {
    AND: [
      upcomingWhere(now),
      { organizerUserId: personId },
      { visibility: 'public' },
      ...(viewerId ? [notBlockedInGroupWhere(viewerId)] : []),
    ],
  };
}

const upcomingWhere = (now: Date): Prisma.EventWhereInput => ({
  status: 'published',
  ...eventNotOverWhere(now),
});

/** Where the person goes: what they organize, or where they have an approved place. */
const goesToWhere = (personId: string): Prisma.EventWhereInput => ({
  OR: [
    { organizerUserId: personId },
    { participations: { some: { userId: personId, status: 'approved' } } },
  ],
});
