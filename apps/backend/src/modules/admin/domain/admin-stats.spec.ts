import {
  countsByCity,
  resolutionStats,
  startOfPragueWeek,
  topByCount,
  weeklyCounts,
} from './admin-stats';

describe('startOfPragueWeek (#353)', () => {
  it('Monday 00:00 in Prague, winter time', () => {
    // Wednesday 9. 12. 2026, 15:00 in Prague
    const now = new Date('2026-12-09T14:00:00Z');
    expect(startOfPragueWeek(now).toISOString()).toBe(
      '2026-12-06T23:00:00.000Z',
    );
    expect(startOfPragueWeek(now, -1).toISOString()).toBe(
      '2026-11-29T23:00:00.000Z',
    );
    expect(startOfPragueWeek(now, 1).toISOString()).toBe(
      '2026-12-13T23:00:00.000Z',
    );
  });

  it('Sunday late evening is still its week, Monday just after midnight the next', () => {
    expect(
      startOfPragueWeek(new Date('2026-12-13T22:30:00Z')).toISOString(),
    ).toBe('2026-12-06T23:00:00.000Z');
    expect(
      startOfPragueWeek(new Date('2026-12-13T23:05:00Z')).toISOString(),
    ).toBe('2026-12-13T23:00:00.000Z');
  });

  it('across the change to winter time (25. 10. 2026) a week back is a calendar week', () => {
    // Wednesday 28. 10. 2026: its Monday is in winter time, the Monday before in summer time
    const now = new Date('2026-10-28T10:00:00Z');
    expect(startOfPragueWeek(now).toISOString()).toBe(
      '2026-10-25T23:00:00.000Z',
    );
    expect(startOfPragueWeek(now, -1).toISOString()).toBe(
      '2026-10-18T22:00:00.000Z',
    );
  });
});

describe('weeklyCounts (#353)', () => {
  it('eight weeks, oldest first, each event in the week it was created', () => {
    const now = new Date('2026-12-09T14:00:00Z');
    const weeks = weeklyCounts(
      [
        new Date('2026-12-07T08:00:00Z'), // this week
        new Date('2026-12-06T22:59:00Z'), // Sunday 23:59 in Prague: last week
        new Date('2026-10-12T10:00:00Z'), // the oldest week shown
      ],
      now,
    );

    expect(weeks).toHaveLength(8);
    expect(weeks[0].weekStart.toISOString()).toBe('2026-10-18T22:00:00.000Z');
    expect(weeks.map((week) => week.count)).toEqual([0, 0, 0, 0, 0, 0, 1, 1]);
  });
});

describe('resolutionStats (#353)', () => {
  it('the average hours to the decision and how many within two days', () => {
    const at = (iso: string): Date => new Date(iso);
    expect(
      resolutionStats([
        {
          createdAt: at('2026-12-01T10:00:00Z'),
          resolvedAt: at('2026-12-02T10:00:00Z'),
        },
        {
          createdAt: at('2026-12-01T10:00:00Z'),
          resolvedAt: at('2026-12-03T10:00:00Z'),
        },
        {
          createdAt: at('2026-12-01T10:00:00Z'),
          resolvedAt: at('2026-12-05T10:00:00Z'),
        },
      ]),
    ).toEqual({ averageHours: 56, total: 3, withinGoal: 2 });
  });

  it('nothing closed: no average', () => {
    expect(resolutionStats([])).toEqual({
      averageHours: null,
      total: 0,
      withinGoal: 0,
    });
  });
});

describe('topByCount and countsByCity (#353)', () => {
  it('the five largest, ties in Czech order', () => {
    expect(
      topByCount([
        { name: 'Šachy', count: 3 },
        { name: 'Běh', count: 9 },
        { name: 'Čtení', count: 3 },
        { name: 'Jóga', count: 1 },
        { name: 'Lezení', count: 5 },
        { name: 'Tenis', count: 2 },
      ]).map((row) => row.name),
    ).toEqual(['Běh', 'Lezení', 'Čtení', 'Šachy', 'Tenis']);
  });

  it('a district counts to its city', () => {
    const localities = new Map([
      ['praha', { name: 'Praha', parentId: null }],
      ['praha-3', { name: 'Praha 3', parentId: 'praha' }],
      ['praha-7', { name: 'Praha 7', parentId: 'praha' }],
      ['brno', { name: 'Brno', parentId: null }],
    ]);
    expect(
      countsByCity(
        [
          { localityId: 'praha-3', count: 2 },
          { localityId: 'praha-7', count: 3 },
          { localityId: 'brno', count: 4 },
          { localityId: 'praha', count: 1 },
        ],
        localities,
      ),
    ).toEqual([
      { name: 'Praha', count: 6 },
      { name: 'Brno', count: 4 },
    ]);
  });
});
