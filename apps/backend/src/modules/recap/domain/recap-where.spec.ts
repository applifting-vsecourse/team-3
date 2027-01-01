import { parseRecapPeriod } from './recap-period';
import { attendedWhere, missedWhere, organizedWhere } from './recap-where';

const period = parseRecapPeriod('2026-11')!;
const now = new Date('2026-12-01T08:00:00Z');
const home = { lat: 50, lng: 14 };

describe('what a recap counts', () => {
  it('only published events of the period that are over', () => {
    for (const where of [
      attendedWhere('me', period, now),
      organizedWhere('me', period, now),
      missedWhere('me', ['a1'], home, period, now),
    ]) {
      expect(where).toMatchObject({
        status: 'published',
        startsAt: { gte: period.from, lt: period.to },
        OR: [
          { endsAt: { lte: now } },
          { endsAt: null, startsAt: { lt: new Date('2026-11-30T23:00:00Z') } },
        ],
      });
    }
  });

  it('only where I had an approved place', () => {
    expect(attendedWhere('me', period, now).participations).toEqual({
      some: { userId: 'me', status: 'approved' },
    });
  });

  it('what I missed is public, near, not mine and not of a group that blocked me', () => {
    const where = missedWhere('me', ['a1'], home, period, now);
    expect(where).toMatchObject({
      visibility: 'public',
      activityId: { in: ['a1'] },
      organizerUserId: { not: 'me' },
      participations: {
        none: {
          userId: 'me',
          status: { in: ['approved', 'pending', 'rejected', 'removed'] },
        },
      },
    });
    expect(JSON.stringify(where.AND)).toContain('"blocked"');
    expect(where.lat).toEqual({
      gte: expect.closeTo(49.775, 2),
      lte: expect.closeTo(50.225, 2),
    });
  });

  it('without anything I like, anything near counts', () => {
    expect(missedWhere('me', [], home, period, now)).not.toHaveProperty(
      'activityId',
    );
  });
});
