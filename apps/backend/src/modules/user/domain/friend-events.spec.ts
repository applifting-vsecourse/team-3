import { Prisma } from '@/generated/prisma/client';
import { eventNotOverWhere } from '@/modules/event/domain/event-over';
import { notBlockedInGroupWhere } from '@/modules/event/repositories/blocked-group-where';
import {
  friendUpcomingEventsWhere,
  organizingEventsWhere,
  publicUpcomingEventsWhere,
} from './friend-events';

const now = new Date('2026-11-19T10:00:00.000Z');
const [when, theirs, visible] = friendUpcomingEventsWhere(
  'friend',
  'viewer',
  now,
).AND as Prisma.EventWhereInput[];

describe('friendUpcomingEventsWhere („Kam jde“, #307)', () => {
  it('published events that are not over yet: never cancelled, hidden or deleted', () => {
    expect(when).toEqual({ status: 'published', ...eventNotOverWhere(now) });
  });

  it('where the friend has an approved place or which they organize', () => {
    expect(theirs).toEqual({
      OR: [
        { organizerUserId: 'friend' },
        { participations: { some: { userId: 'friend', status: 'approved' } } },
      ],
    });
  });

  // decided 18. 11.: only what the viewer could see themselves
  it('public, or members-only of an active group the viewer is an active member of', () => {
    expect(visible).toEqual({
      OR: [
        { visibility: 'public' },
        {
          visibility: 'members',
          group: {
            status: 'active',
            members: { some: { userId: 'viewer', status: 'active' } },
          },
        },
      ],
    });
  });

  it('never a link-only (private) event', () => {
    expect(JSON.stringify(visible)).not.toContain('private');
  });
});

/**
 * A tiny evaluator of exactly the Prisma operators these `where`s use (AND, OR, equality, null,
 * gt/gte/lt/lte, `some`), so the invite's count is checked against events, not just its shape.
 */
type Row = Record<string, unknown>;
function matches(row: Row, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([key, condition]) => {
    if (key === 'AND')
      return (condition as Row[]).every((item) => matches(row, item));
    if (key === 'OR')
      return (condition as Row[]).some((item) => matches(row, item));
    const value = row[key];
    if (condition === null || typeof condition !== 'object')
      return value === condition;
    const ops = condition as Row;
    if ('some' in ops)
      return (value as Row[]).some((item) => matches(item, ops.some as Row));
    const at = value as Date;
    return (
      (!('gt' in ops) || at > (ops.gt as Date)) &&
      (!('gte' in ops) || at >= (ops.gte as Date)) &&
      (!('lt' in ops) || at < (ops.lt as Date)) &&
      (!('lte' in ops) || at <= (ops.lte as Date))
    );
  });
}

describe('publicUpcomingEventsWhere (počet akcí u pozvánky, #554)', () => {
  const where = publicUpcomingEventsWhere('inviter', now) as Row;
  const tomorrow = new Date('2026-11-20T16:00:00.000Z');
  const event = (overrides: Row = {}): Row => ({
    status: 'published',
    visibility: 'public',
    startsAt: tomorrow,
    endsAt: null,
    organizerUserId: 'someone',
    participations: [{ userId: 'inviter', status: 'approved' }],
    ...overrides,
  });

  it('counts a public, published event that is not over where the inviter goes', () => {
    expect(matches(event(), where)).toBe(true);
  });

  it('counts one the inviter organizes', () => {
    expect(
      matches(event({ organizerUserId: 'inviter', participations: [] }), where),
    ).toBe(true);
  });

  it('counts one going on right now', () => {
    expect(
      matches(
        event({
          startsAt: new Date('2026-11-19T09:00:00.000Z'),
          endsAt: new Date('2026-11-19T11:00:00.000Z'),
        }),
        where,
      ),
    ).toBe(true);
  });

  it.each(['private', 'members'])('never a %s event', (visibility) => {
    expect(matches(event({ visibility }), where)).toBe(false);
  });

  it.each(['cancelled', 'hidden', 'deleted'])('never a %s event', (status) => {
    expect(matches(event({ status }), where)).toBe(false);
  });

  it('never a past event', () => {
    expect(
      matches(
        event({
          startsAt: new Date('2026-11-18T16:00:00.000Z'),
          endsAt: new Date('2026-11-18T18:00:00.000Z'),
        }),
        where,
      ),
    ).toBe(false);
    expect(
      matches(event({ startsAt: new Date('2026-11-18T16:00:00.000Z') }), where),
    ).toBe(false);
  });

  it('never one where the inviter only asked or was turned down', () => {
    for (const status of ['pending', 'rejected'])
      expect(
        matches(
          event({ participations: [{ userId: 'inviter', status }] }),
          where,
        ),
      ).toBe(false);
  });
});

describe('organizingEventsWhere („Pořádá“, QA-A013)', () => {
  const now = new Date('2026-12-07T10:00:00.000Z');

  it('upcoming public events the person organizes, nothing members-only or link-only', () => {
    const where = organizingEventsWhere('u-petra', null, now);
    const rules = where.AND as Prisma.EventWhereInput[];

    expect(rules).toContainEqual({ organizerUserId: 'u-petra' });
    expect(rules).toContainEqual({ visibility: 'public' });
    expect(rules[0]).toMatchObject({ status: 'published' });
    expect(rules).toHaveLength(3);
  });

  it('a signed-in viewer never sees the events of a group that blocked them (#63)', () => {
    const rules = organizingEventsWhere('u-petra', 'u-jakub', now)
      .AND as Prisma.EventWhereInput[];

    expect(rules).toContainEqual(notBlockedInGroupWhere('u-jakub'));
  });
});
