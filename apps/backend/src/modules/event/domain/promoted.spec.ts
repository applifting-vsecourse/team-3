import {
  isPromotedAt,
  isPromotingList,
  placementOf,
  promotedFirst,
  withPromoted,
} from './promoted';

const now = new Date('2026-11-29T10:00:00.000Z');
const later = new Date('2026-11-30T10:00:00.000Z');
const earlier = new Date('2026-11-28T10:00:00.000Z');

describe('isPromotedAt (#69)', () => {
  const topped = { promotedUntil: later, startsAt: later, status: 'published' };

  it('a published event before its start, topped until a moment ahead', () => {
    expect(isPromotedAt(topped, now)).toBe(true);
  });

  it.each([
    ['never topped', { ...topped, promotedUntil: null }],
    ['its topping ended', { ...topped, promotedUntil: earlier }],
    ['it ends exactly now', { ...topped, promotedUntil: now }],
    ['it has started', { ...topped, startsAt: now }],
    ['cancelled', { ...topped, status: 'cancelled' }],
    ['deactivated', { ...topped, status: 'hidden' }],
  ])('not when %s', (_, event) => {
    expect(isPromotedAt(event, now)).toBe(false);
  });
});

describe('placementOf', () => {
  const event = {
    promotedUntil: later,
    startsAt: later,
    status: 'published',
    promotions: [{ endsAt: later, notifiedCount: 0 }],
  };

  it('both run: until when each of them does', () => {
    expect(placementOf(event, now)).toEqual({
      promotedUntil: later,
      recommendedUntil: later,
      hasPromotionReachedPeople: false,
    });
  });

  it('says when people already got the running promotion’s upozornění', () => {
    const promotions = [{ endsAt: later, notifiedCount: 12 }];
    expect(placementOf({ ...event, promotions }, now)).toMatchObject({
      hasPromotionReachedPeople: true,
    });
    expect(
      placementOf({ ...event, promotions, status: 'cancelled' }, now),
    ).toMatchObject({ hasPromotionReachedPeople: false });
  });

  it('both stop at the new start when the event moves closer', () => {
    const startsAt = new Date('2026-11-29T18:00:00.000Z');
    expect(placementOf({ ...event, startsAt }, now)).toEqual({
      promotedUntil: startsAt,
      recommendedUntil: startsAt,
      hasPromotionReachedPeople: false,
    });
  });

  it('moving the event later does not extend either placement', () => {
    const startsAt = new Date('2026-12-01T10:00:00.000Z');
    expect(placementOf({ ...event, startsAt }, now)).toEqual({
      promotedUntil: later,
      recommendedUntil: later,
      hasPromotionReachedPeople: false,
    });
  });

  it('what doesn’t run is null', () => {
    expect(
      placementOf({ ...event, promotedUntil: earlier, promotions: [] }, now),
    ).toEqual({
      promotedUntil: null,
      recommendedUntil: null,
      hasPromotionReachedPeople: false,
    });
  });

  it.each([
    ['cancelled', { ...event, status: 'cancelled' }],
    ['begun', { ...event, startsAt: now }],
  ])('nothing for an event %s', (_, over) => {
    expect(placementOf(over, now)).toEqual({
      promotedUntil: null,
      recommendedUntil: null,
      hasPromotionReachedPeople: false,
    });
  });
});

const ev = (
  id: string,
  isPromoted = false,
): { id: string; isPromoted: boolean } => ({ id, isPromoted });

describe('promotedFirst', () => {
  it('topped first, each part in its own order (stable)', () => {
    expect(
      promotedFirst([ev('a'), ev('b', true), ev('c'), ev('d', true)]).map(
        (e) => e.id,
      ),
    ).toEqual(['b', 'd', 'a', 'c']);
  });

  it('nothing topped: the order stays', () => {
    expect(promotedFirst([ev('a'), ev('b')]).map((e) => e.id)).toEqual([
      'a',
      'b',
    ]);
  });
});

describe('withPromoted', () => {
  it('adds the topped events the limit cut off, topped first, once each, at most the limit', () => {
    const list = [ev('a'), ev('b', true), ev('c')];
    const promoted = [ev('b', true), ev('far', true)];

    expect(withPromoted(list, promoted, 3, true).map((e) => e.id)).toEqual([
      'b',
      'far',
      'a',
    ]);
  });

  it('ignores a row that is no longer topped', () => {
    expect(
      withPromoted([ev('a')], [ev('x')], 5, true).map((e) => e.id),
    ).toEqual(['a']);
  });
});

describe('withPromoted in a list without a place (review #567)', () => {
  it('keeps the order: a topped event stays where it is and none is added', () => {
    const nearest = [ev('8km'), ev('30km'), ev('212km', true)];
    const promoted = [ev('212km', true), ev('300km', true)];

    expect(withPromoted(nearest, promoted, 3, false).map((e) => e.id)).toEqual([
      '8km',
      '30km',
      '212km',
    ]);
  });
});

describe('isPromotingList', () => {
  it.each([
    ['a locality', { localityId: 'praha' }],
    ['an okolí', { radiusKm: 10 }],
    ['a map area', { bbox: { north: 50, south: 49, east: 15, west: 14 } }],
  ])('promotes with %s', (_, filters) => {
    expect(isPromotingList(filters)).toBe(true);
  });

  it.each([
    ['all of Czechia', {}],
    [
      'all of Czechia by distance from a point (#299)',
      { point: { lat: 49.2, lng: 16.6 } },
    ],
    ['Proběhlé', { localityId: 'praha', past: true }],
  ])('not in %s', (_, filters) => {
    expect(isPromotingList(filters)).toBe(false);
  });
});
