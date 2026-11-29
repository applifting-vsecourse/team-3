import { isPromotedAt, promotedFirst, withPromoted } from './promoted';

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

    expect(withPromoted(list, promoted, 3).map((e) => e.id)).toEqual([
      'b',
      'far',
      'a',
    ]);
  });

  it('ignores a row that is no longer topped', () => {
    expect(withPromoted([ev('a')], [ev('x')], 5).map((e) => e.id)).toEqual([
      'a',
    ]);
  });
});
