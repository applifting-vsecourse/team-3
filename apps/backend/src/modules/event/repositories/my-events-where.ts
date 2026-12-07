import { Prisma } from '@/generated/prisma/client';
import { MyEventsTab } from '@/modules/event/domain/event';
import {
  eventNotOverWhere,
  eventOverWhere,
} from '@/modules/event/domain/event-over';
import { NO_NEW_REQUEST_STATUSES } from '@/modules/event/domain/participation';

/** The events the user runs: created by them, or of a group they are an active admin of (B-055). */
const organizedByWhere = (userId: string): Prisma.EventWhereInput[] => [
  { organizerUserId: userId },
  {
    group: {
      members: { some: { userId, role: 'admin', status: 'active' } },
    },
  },
];

/**
 * Prisma `where` for a tab of „Moje akce“ (B-035). A pure function so the
 * sorting into tabs can be tested without a database (CI has none).
 * - `attending`: an approved place or a request still waiting, the user's own
 *   event too when they joined it (Q12); a waiting request only until the
 *   event starts, as it can't be decided after that (#465, review #506); and
 *   an event the user waits for a place at (PO-08, #547) – not a
 *   participation, so only here – also only until it starts: no one can join
 *   a started event (EVENT_STARTED) and no place-freed comes then (review #550);
 * - `organizing`: the events the user created and the events of the groups
 *   they are an active admin of (B-055), as they manage those too;
 * - `groups` (Z mých skupin, #304): published events of the active groups the
 *   user is an active member of (not an admin: those are in `organizing`),
 *   open to them (public or members-only, not link-only), not their own (an
 *   organizer who is a plain member now still runs it, in `organizing`),
 *   that they can still ask to join: no place, no waiting request, and not
 *   rejected or removed by the organizer (`NO_NEW_REQUEST_STATUSES`, as the
 *   lists of #182).
 * - `past` (Proběhlé, #367): the events that are over (`eventOverWhere`,
 *   #272) where the user had an approved place – the same history the profile
 *   showed until #367 – or that they ran (PO 26. 11.). A request never
 *   approved isn't history.
 * `attending` and `organizing` list the events that are not over yet (#272),
 * also one going on right now: joining or leaving it is no longer possible
 * (EVENT_STARTED), but it is still where the user goes; past ones are `past`.
 * They keep cancelled ones with their label, and so does `past` („Zrušeno ·
 * Akce se nekonala“, no rating). `groups` lists only events that haven't
 * started – one can't join once it runs – and no cancelled ones (there is
 * nothing to go to). Hidden and deleted never.
 * - `saved` (Uložené, PO-07 #546): the events the user bookmarked, while they
 *   are published and not over – a cancelled or past one has nothing left to
 *   decide, so it drops out rather than lingering with a label. A
 *   members-only one only while the user may still see it (`canView` of the
 *   detail: the organizer or an active member of the group), so leaving the
 *   group takes it away too.
 */
export const buildMyEventsWhere = (
  tab: MyEventsTab,
  userId: string,
  now: Date,
): Prisma.EventWhereInput => {
  if (tab === 'past') {
    return {
      AND: [
        { status: { in: ['published', 'cancelled'] }, ...eventOverWhere(now) },
        {
          OR: [
            { participations: { some: { userId, status: 'approved' } } },
            // PO 26. 11.: an event I ran without joining it left Pořádám once over and
            // showed nowhere; it is my history too, as in Pořádám
            ...organizedByWhere(userId),
          ],
        },
      ],
    };
  }
  if (tab === 'saved') {
    return {
      AND: [
        { status: 'published', ...eventNotOverWhere(now) },
        { savedBy: { some: { userId } } },
        {
          OR: [
            { visibility: { not: 'members' } },
            { organizerUserId: userId },
            { group: { members: { some: { userId, status: 'active' } } } },
          ],
        },
      ],
    };
  }
  if (tab === 'groups') {
    return {
      AND: [
        { status: 'published', startsAt: { gt: now } },
        { visibility: { in: ['public', 'members'] } },
        { organizerUserId: { not: userId } },
        {
          group: {
            status: 'active',
            members: {
              some: { userId, role: 'member', status: 'active' },
            },
          },
        },
        {
          // the page says „přihlásíš se na detailu akce“: only what decideJoin would take
          participations: {
            none: { userId, status: { in: NO_NEW_REQUEST_STATUSES } },
          },
        },
        // waiting for a place, it is under „Čekám na místo“ in attending, once (QA-A240)
        { waitlist: { none: { userId } } },
      ],
    };
  }
  return {
    AND: [
      { status: { in: ['published', 'cancelled'] }, ...eventNotOverWhere(now) },
      tab === 'attending'
        ? {
            OR: [
              { participations: { some: { userId, status: 'approved' } } },
              // a request left waiting when the event started can't be decided any
              // more (#465): it isn't „Čeká na schválení“, nor is it a place
              {
                startsAt: { gt: now },
                participations: { some: { userId, status: 'pending' } },
              },
              // a cancelled event has no place to wait for, nor a started one (review #550)
              {
                status: 'published',
                startsAt: { gt: now },
                waitlist: { some: { userId } },
              },
            ],
          }
        : { OR: organizedByWhere(userId) },
    ],
  };
};
