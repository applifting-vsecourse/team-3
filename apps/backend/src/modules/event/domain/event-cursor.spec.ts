import {
  decodeCursor,
  encodeCursor,
  EventCursor,
  isAfterCursor,
} from './event-cursor';

const at = (patch: Partial<EventCursor> = {}): EventCursor => ({
  isPromoted: false,
  key: 0,
  startsAt: new Date('2026-12-10T17:00:00Z'),
  id: 'm',
  ...patch,
});
const later = new Date('2026-12-11T17:00:00Z');

describe('event cursor (#374)', () => {
  it('survives the round trip and refuses anything else', () => {
    const cursor = at({ key: 10.0412345678, isPromoted: true });
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
    expect(decodeCursor('nonsense')).toBeUndefined();
    expect(
      decodeCursor(Buffer.from('[1,2]').toString('base64url')),
    ).toBeUndefined();
  });

  it('date: soonest first, then by id; Proběhlé the other way round', () => {
    const order = { sort: 'date' as const };
    expect(isAfterCursor(at({ startsAt: later }), at(), order)).toBe(true);
    expect(isAfterCursor(at({ id: 'n' }), at(), order)).toBe(true);
    expect(isAfterCursor(at({ id: 'a' }), at(), order)).toBe(false);
    expect(isAfterCursor(at(), at(), order)).toBe(false);
    const past = { sort: 'date' as const, past: true };
    expect(isAfterCursor(at({ startsAt: later }), at(), past)).toBe(false);
    expect(isAfterCursor(at({ id: 'a' }), at(), past)).toBe(true);
  });

  it('popular: less interest follows; distance: farther follows', () => {
    const cursor = at({ key: 5 });
    const less = at({ key: 4 });
    expect(isAfterCursor(less, cursor, { sort: 'popular' })).toBe(true);
    expect(isAfterCursor(less, cursor, { sort: 'distance' })).toBe(false);
  });

  it('every other event follows a topped one', () => {
    const cursor = at({ isPromoted: true, startsAt: later });
    expect(isAfterCursor(at(), cursor, { sort: 'date' })).toBe(true);
    expect(isAfterCursor(cursor, at(), { sort: 'date' })).toBe(false);
  });
});
