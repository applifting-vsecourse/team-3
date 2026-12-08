import { Prisma } from '@/generated/prisma/client';
import { PublicEventFilters } from '@/modules/event/domain/event';
import { eventOverWhere } from '@/modules/event/domain/event-over';
import { notBlockedInGroupWhere } from './blocked-group-where';
import { buildPublicEventsWhere } from './public-events-where';

const now = new Date('2026-10-23T08:00:00.000Z');

const VISIBLE_ONLY: Prisma.EventWhereInput = {
  status: 'published',
  visibility: 'public',
  startsAt: { gt: now },
};

const conditionsOf = (filters: PublicEventFilters): Prisma.EventWhereInput[] =>
  buildPublicEventsWhere(filters, now).AND as Prisma.EventWhereInput[];

describe('buildPublicEventsWhere', () => {
  it('without filters returns only published, public, upcoming events', () => {
    expect(buildPublicEventsWhere({}, now)).toEqual({ AND: [VISIBLE_ONLY] });
  });

  it('a signed-in viewer never gets the events of a group that blocked them (#63)', () => {
    expect(conditionsOf({ viewerId: 'u-jakub' })).toEqual([
      VISIBLE_ONLY,
      notBlockedInGroupWhere('u-jakub'),
    ]);
    expect(conditionsOf({ past: true, viewerId: 'u-jakub' })).toContainEqual(
      notBlockedInGroupWhere('u-jakub'),
    );
  });

  describe('members-only events of the viewer’s groups (Podobné akce, #351)', () => {
    it('adds those of an active membership or the viewer’s own, never private ones', () => {
      expect(
        conditionsOf({ viewerId: 'u-jakub', membersOnlyOfViewer: true })[0],
      ).toEqual({
        status: 'published',
        startsAt: { gt: now },
        OR: [
          { visibility: 'public' },
          {
            visibility: 'members',
            OR: [
              {
                group: {
                  members: { some: { userId: 'u-jakub', status: 'active' } },
                },
              },
              { organizerUserId: 'u-jakub' },
            ],
          },
        ],
      });
    });

    it('a visitor without a viewer still gets only public events', () => {
      expect(conditionsOf({ membersOnlyOfViewer: true })[0]).toEqual(
        VISIBLE_ONLY,
      );
    });

    it('Proběhlé stays public only', () => {
      expect(
        conditionsOf({
          past: true,
          viewerId: 'u-jakub',
          membersOnlyOfViewer: true,
        })[0],
      ).toMatchObject({ visibility: 'public' });
    });
  });

  // Past (startsAt <= now), cancelled / hidden / deleted (status), private and
  // members-only (visibility) events are excluded under every combination.
  it.each<[string, PublicEventFilters]>([
    ['locality', { localityId: 'l-praha' }],
    ['date range', { dateFrom: '2026-10-01', dateTo: '2026-10-30' }],
    ['activity', { activityIds: ['a-volejbal'] }],
    ['category', { categoryIds: ['c-hry'] }],
    ['map area', { bbox: { west: 14.3, south: 50, east: 14.6, north: 50.15 } }],
    [
      'all filters',
      {
        localityId: 'l-praha-8',
        dateFrom: '2026-10-24',
        dateTo: '2026-10-25',
        activityIds: ['a-volejbal'],
        categoryIds: ['c-hry'],
        capacity: 'missing',
      },
    ],
  ])('keeps the visibility rule with a %s filter', (_, filters) => {
    const conditions = conditionsOf(filters);
    expect(conditions[0]).toEqual(VISIBLE_ONLY);
    // no other condition touches status or visibility, even nested in an OR,
    // so none can loosen them
    const rest = JSON.stringify(conditions.slice(1));
    expect(rest).not.toMatch(/"(status|visibility)"/);
  });

  describe('Proběhlé (#61)', () => {
    const PAST_ONLY: Prisma.EventWhereInput = {
      status: 'published',
      visibility: 'public',
      ...eventOverWhere(now),
    };

    it('published public events that are over, by the one rule (#272)', () => {
      expect(conditionsOf({ past: true })).toEqual([PAST_ONLY]);
    });

    it('never cancelled, hidden, private or members-only, whatever else is filtered', () => {
      const conditions = conditionsOf({
        past: true,
        localityId: 'l-praha',
        activityIds: ['a-volejbal'],
        categoryIds: ['c-hry'],
        q: 'volejbal',
      });
      expect(conditions[0]).toEqual(PAST_ONLY);
      expect(JSON.stringify(conditions.slice(1))).not.toMatch(
        /"(status|visibility)"/,
      );
    });

    it('replaces the date range: dateFrom and dateTo are ignored (review #323)', () => {
      expect(
        conditionsOf({
          past: true,
          dateFrom: '2026-10-01',
          dateTo: '2026-12-31',
        }),
      ).toEqual([PAST_ONLY]);
    });

    it('combines with the other filters (AND)', () => {
      expect(
        conditionsOf({ past: true, localityId: 'l-praha-8' }),
      ).toContainEqual({
        OR: [
          { localityId: 'l-praha-8' },
          { locality: { parentId: 'l-praha-8' } },
        ],
      });
    });
  });

  it('a date from the past does not bring back events that already started', () => {
    expect(conditionsOf({ dateFrom: '2026-10-01' })).toEqual([
      VISIBLE_ONLY,
      { startsAt: { gte: new Date('2026-09-30T22:00:00.000Z') } },
    ]);
  });

  it('dateFrom and dateTo are whole Prague days, both inclusive', () => {
    // Sat 24. 10. (summer time) to Sun 25. 10. (summer time ends that night)
    expect(
      conditionsOf({ dateFrom: '2026-10-24', dateTo: '2026-10-25' }),
    ).toEqual([
      VISIBLE_ONLY,
      { startsAt: { gte: new Date('2026-10-23T22:00:00.000Z') } },
      { startsAt: { lt: new Date('2026-10-25T23:00:00.000Z') } },
    ]);
  });

  it('a locality matches itself and its districts', () => {
    expect(conditionsOf({ localityId: 'l-praha' })).toContainEqual({
      OR: [{ localityId: 'l-praha' }, { locality: { parentId: 'l-praha' } }],
    });
  });

  it('activities and categories add up (OR)', () => {
    expect(
      conditionsOf({ activityIds: ['a1', 'a2'], categoryIds: ['c1'] }),
    ).toEqual([
      VISIBLE_ONLY,
      {
        OR: [
          { activityId: { in: ['a1', 'a2'] } },
          { activity: { categoryId: { in: ['c1'] } } },
        ],
      },
    ]);
  });

  it('a category filters by categoryId, so activities added later match too', () => {
    expect(conditionsOf({ categoryIds: ['c1'] })).toEqual([
      VISIBLE_ONLY,
      { OR: [{ activity: { categoryId: { in: ['c1'] } } }] },
    ]);
  });

  it('empty activity and category lists do not filter', () => {
    expect(conditionsOf({ activityIds: [], categoryIds: [] })).toEqual([
      VISIBLE_ONLY,
    ]);
  });

  it('capacity is not part of the query (the service applies it)', () => {
    expect(conditionsOf({ capacity: 'free' })).toEqual([VISIBLE_ONLY]);
    expect(conditionsOf({ capacity: 'missing' })).toEqual([VISIBLE_ONLY]);
  });

  it('keeps to the map area by the place of the event, together with the locality', () => {
    expect(
      conditionsOf({
        localityId: 'l-praha',
        bbox: { west: 14.3, south: 50, east: 14.6, north: 50.15 },
      }),
    ).toContainEqual({
      lat: { gte: 50, lte: 50.15 },
      lng: { gte: 14.3, lte: 14.6 },
    });
  });

  it('keeps to the rectangle around the circle, so the service checks fewer events (#57)', () => {
    const conditions = conditionsOf({
      point: { lat: 50, lng: 14 },
      radiusKm: 10,
    });
    const box = conditions.find((c) => 'lat' in c) as {
      lat: { gte: number; lte: number };
      lng: { gte: number; lte: number };
    };
    expect(box.lat.gte).toBeCloseTo(49.91, 2);
    expect(box.lat.lte).toBeCloseTo(50.09, 2);
    expect(box.lng.gte).toBeLessThan(13.87);
    expect(box.lng.lte).toBeGreaterThan(14.13);
  });

  it('a point alone (for distances) filters nothing', () => {
    expect(conditionsOf({ point: { lat: 50, lng: 14 } })).toEqual([
      VISIBLE_ONLY,
    ]);
  });
});
