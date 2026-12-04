import { NextEventSource } from '@/modules/event/domain/next-event';
import { notBlockedInGroupWhere } from './blocked-group-where';
import { buildNextEventsWhere } from './next-events-where';

const now = new Date('2026-11-29T08:00:00.000Z');

const source = (overrides: Partial<NextEventSource>): NextEventSource => ({
  id: 'past',
  activityId: 'a1',
  organizerId: 'u-org',
  groupId: null,
  ...overrides,
});

const VISIBLE_TO_U1 = {
  OR: [
    { visibility: 'public' },
    {
      visibility: 'members',
      OR: [
        { group: { members: { some: { userId: 'u1', status: 'active' } } } },
        { organizerUserId: 'u1' },
      ],
    },
  ],
};

describe('buildNextEventsWhere (#548)', () => {
  it('published events that have not started, of the organizers and groups, visible to the viewer', () => {
    expect(
      buildNextEventsWhere(
        [
          source({ id: 'p1', organizerId: 'u-org' }),
          source({ id: 'p2', organizerId: 'u-org' }),
          source({ id: 'p3', organizerId: 'u-admin', groupId: 'g1' }),
        ],
        'u1',
        now,
      ),
    ).toEqual({
      AND: [
        { status: 'published', startsAt: { gt: now } },
        {
          OR: [
            { groupId: { in: ['g1'] } },
            // a group's event looks in its group, not at its organizer
            { organizerUserId: { in: ['u-org'] } },
          ],
        },
        VISIBLE_TO_U1,
        // never one of a group that blocked the viewer (#63)
        notBlockedInGroupWhere('u1'),
      ],
    });
  });

  it('never a link-only (private) event, nor a members-only one outside the viewer’s groups', () => {
    const where = buildNextEventsWhere([source({})], 'u1', now);
    const visibility = (where.AND as object[])[2];
    expect(visibility).toEqual(VISIBLE_TO_U1);
    expect(JSON.stringify(visibility)).not.toContain('private');
  });

  it('only groups when every attended event is a group’s', () => {
    const where = buildNextEventsWhere([source({ groupId: 'g1' })], 'u1', now);
    expect((where.AND as object[])[1]).toEqual({
      OR: [{ groupId: { in: ['g1'] } }],
    });
  });
});
