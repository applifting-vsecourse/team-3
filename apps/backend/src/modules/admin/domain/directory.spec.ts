import {
  eventDirectoryWhere,
  groupDirectoryWhere,
  hiddenEventOrder,
  normaliseSearch,
  pageSegments,
  reasonCounts,
  reportsByResponsibleUser,
  userDirectoryWhere,
} from './directory';

const now = new Date('2026-12-06T10:00:00.000Z');

describe('normaliseSearch', () => {
  it('trims and drops an empty search', () => {
    expect(normaliseSearch('  volejbal ')).toBe('volejbal');
    expect(normaliseSearch('   ')).toBeUndefined();
    expect(normaliseSearch(undefined)).toBeUndefined();
  });
});

describe('eventDirectoryWhere (#353)', () => {
  it('never lists deleted events', () => {
    expect(eventDirectoryWhere('all', undefined, [])).toEqual({
      AND: [{ status: { not: 'deleted' } }],
    });
  });

  it('filters by status, and „Nahlášené“ by the events with an open report', () => {
    expect(eventDirectoryWhere('hidden', undefined, []).AND).toContainEqual({
      status: 'hidden',
    });
    expect(
      eventDirectoryWhere('reported', undefined, ['e1']).AND,
    ).toContainEqual({ id: { in: ['e1'] } });
  });

  it('„Lokalita“: a city includes its districts, as on /akce', () => {
    expect(
      eventDirectoryWhere('all', undefined, [], 'l-praha').AND,
    ).toContainEqual({
      OR: [{ localityId: 'l-praha' }, { locality: { parentId: 'l-praha' } }],
    });
  });

  it('searches the title, the place and the organizer, case-insensitive', () => {
    const where = eventDirectoryWhere('all', 'dvořák', []);
    const search = (where.AND as object[])[1] as { OR: object[] };
    expect(search.OR).toContainEqual({
      organizer: { name: { contains: 'dvořák', mode: 'insensitive' } },
    });
    expect(search.OR).toContainEqual({
      locality: { name: { contains: 'dvořák', mode: 'insensitive' } },
    });
    expect(search.OR).toHaveLength(5);
  });
});

describe('userDirectoryWhere (#353)', () => {
  it('leaves deleted accounts out and filters blocked, active and with a report', () => {
    expect(userDirectoryWhere('all', undefined, [], now)).toEqual({
      AND: [{ deletedAt: null }],
    });
    expect(
      userDirectoryWhere('blocked', undefined, [], now).AND,
    ).toContainEqual({ blockedAt: { not: null } });
    expect(userDirectoryWhere('active', undefined, [], now).AND).toContainEqual(
      {
        blockedAt: null,
      },
    );
    expect(
      userDirectoryWhere('reported', undefined, ['u1'], now).AND,
    ).toContainEqual({ id: { in: ['u1'] } });
  });

  it('„Noví za 7 dní“ counts from now', () => {
    expect(userDirectoryWhere('new', undefined, [], now).AND).toContainEqual({
      createdAt: { gte: new Date('2026-11-29T10:00:00.000Z') },
    });
  });

  it('searches the name, the nickname and the e-mail', () => {
    const where = userDirectoryWhere('all', 'marek', [], now);
    expect((where.AND as object[])[1]).toEqual({
      OR: [
        { name: { contains: 'marek', mode: 'insensitive' } },
        { nickname: { contains: 'marek', mode: 'insensitive' } },
        { email: { contains: 'marek', mode: 'insensitive' } },
      ],
    });
  });
});

describe('groupDirectoryWhere (#353)', () => {
  it('lists inactive groups too and filters by status or an open report', () => {
    expect(groupDirectoryWhere('all', undefined, [])).toEqual({ AND: [] });
    // deactivated by an admin or by the superadmin (#71)
    expect(groupDirectoryWhere('inactive', undefined, []).AND).toContainEqual({
      status: { in: ['inactive', 'hidden'] },
    });
    expect(
      groupDirectoryWhere('reported', undefined, ['g1']).AND,
    ).toContainEqual({ id: { in: ['g1'] } });
  });
});

describe('pageSegments', () => {
  it('takes the first list first and goes on into the next', () => {
    expect(pageSegments([3, 50, 10], 1, 20)).toEqual([
      { skip: 0, take: 3 },
      { skip: 0, take: 17 },
      { skip: 0, take: 0 },
    ]);
  });

  it('skips whole lists the page is past', () => {
    expect(pageSegments([3, 50, 10], 3, 20)).toEqual([
      { skip: 3, take: 0 },
      { skip: 37, take: 13 },
      { skip: 0, take: 7 },
    ]);
  });

  it('returns nothing past the end and treats page 0 as the first', () => {
    expect(pageSegments([3, 4], 2, 20)).toEqual([
      { skip: 3, take: 0 },
      { skip: 4, take: 0 },
    ]);
    expect(pageSegments([5], 0, 20)).toEqual([{ skip: 0, take: 5 }]);
  });
});

describe('reportsByResponsibleUser', () => {
  it('counts reports and targets for the user behind each target', () => {
    const owners = new Map([
      ['event:e1', ['u1']],
      ['group:g1', ['u1', 'u2']],
    ]);
    const counts = reportsByResponsibleUser(
      [
        { targetType: 'event', targetId: 'e1' },
        { targetType: 'event', targetId: 'e1' },
        { targetType: 'group', targetId: 'g1' },
        { targetType: 'user', targetId: 'u3' },
        { targetType: 'event', targetId: 'gone' },
      ],
      owners,
    );
    expect(counts.get('u1')).toEqual({ reports: 3, targets: 2 });
    expect(counts.get('u2')).toEqual({ reports: 1, targets: 1 });
    expect(counts.get('u3')).toEqual({ reports: 1, targets: 1 });
    expect(counts.size).toBe(3);
  });
});

describe('reasonCounts', () => {
  it('counts reasons, the most frequent first, the older fraud as spam', () => {
    expect(reasonCounts(['other', 'spam', 'fraud'])).toEqual([
      { reason: 'spam', count: 2 },
      { reason: 'other', count: 1 },
    ]);
  });
});

describe('hiddenEventOrder (review #676)', () => {
  const event = (
    id: string,
    startsAt: string,
  ): { id: string; startsAt: Date } => ({
    id,
    startsAt: new Date(startsAt),
  });

  it('the reported first, then the newest deactivation, the unknown last by date', () => {
    const order = hiddenEventOrder(
      [
        event('old', '2026-12-20T10:00:00Z'),
        event('unknown', '2026-12-30T10:00:00Z'),
        event('new', '2026-11-01T10:00:00Z'),
        event('reported', '2026-10-01T10:00:00Z'),
      ],
      new Set(['reported']),
      new Map([
        ['old', new Date('2026-11-20T10:00:00Z')],
        ['new', new Date('2026-12-05T10:00:00Z')],
        ['reported', new Date('2026-11-01T10:00:00Z')],
      ]),
    );

    expect(order).toEqual(['reported', 'new', 'old', 'unknown']);
  });
});
