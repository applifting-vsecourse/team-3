import { Prisma } from '@/generated/prisma/client';
import { NextEventSource } from '@/modules/event/domain/next-event';
import { notBlockedInGroupWhere } from './blocked-group-where';

/**
 * Prisma `where` for the candidates of „Příště“ (#548, `pickNextEvent`): one
 * query for any number of attended events. A pure function so the rules can
 * be tested without a database (CI has none).
 * - published and not started yet: one can still go;
 * - of the attended events' groups, or of their organizers for the events
 *   without a group;
 * - only what the viewer may open: public, or members-only of a group they
 *   are an active member or admin of (or that they organize). Never a
 *   link-only (`private`) one: its organizer hands the link out themselves;
 * - never one of a group that blocked the viewer (#63).
 */
export const buildNextEventsWhere = (
  sources: NextEventSource[],
  viewerId: string,
  now: Date,
): Prisma.EventWhereInput => {
  const groupIds = unique(sources.map((source) => source.groupId));
  const organizerIds = unique(
    sources
      .filter((source) => source.groupId === null)
      .map((source) => source.organizerId),
  );
  return {
    AND: [
      { status: 'published', startsAt: { gt: now } },
      {
        OR: [
          ...(groupIds.length > 0 ? [{ groupId: { in: groupIds } }] : []),
          ...(organizerIds.length > 0
            ? [{ organizerUserId: { in: organizerIds } }]
            : []),
        ],
      },
      {
        OR: [
          { visibility: 'public' },
          {
            visibility: 'members',
            OR: [
              {
                group: {
                  members: { some: { userId: viewerId, status: 'active' } },
                },
              },
              { organizerUserId: viewerId },
            ],
          },
        ],
      },
      notBlockedInGroupWhere(viewerId),
    ],
  };
};

const unique = (ids: (string | null)[]): string[] => [
  ...new Set(ids.filter((id): id is string => id !== null)),
];
