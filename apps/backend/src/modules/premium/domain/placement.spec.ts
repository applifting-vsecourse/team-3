import { placementsOf, type Placement, type PlacementRow } from './placement';

const now = new Date('2026-10-22T10:00:00.000Z');
const inDays = (days: number): Date =>
  new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

const aRow = (overrides: Partial<PlacementRow> = {}): PlacementRow => ({
  id: 't1',
  startsAt: inDays(-1),
  endsAt: inDays(2),
  refundedAt: null,
  event: {
    id: 'e1',
    title: 'Deskovky',
    status: 'published',
    startsAt: inDays(5),
  },
  ...overrides,
});

const only = (row: PlacementRow): Placement =>
  placementsOf({ toppings: [row], promotions: [] }, now)[0]!;

describe('placementsOf', () => {
  it('toppings and promotions together, the newest first', () => {
    const placements = placementsOf(
      {
        toppings: [
          aRow({ id: 't2', startsAt: inDays(-1) }),
          aRow({ id: 't1', startsAt: inDays(-9), endsAt: inDays(-6) }),
        ],
        promotions: [
          aRow({ id: 'p1', startsAt: inDays(-4), endsAt: inDays(-2) }),
        ],
      },
      now,
    );

    expect(
      placements.map(({ id, kind, isRunning }) => [id, kind, isRunning]),
    ).toEqual([
      ['t2', 'topping', true],
      ['p1', 'promotion', false],
      ['t1', 'topping', false],
    ]);
  });

  it('the event is only its id and title', () => {
    expect(only(aRow())).toEqual({
      id: 't1',
      kind: 'topping',
      event: { id: 'e1', title: 'Deskovky' },
      startsAt: inDays(-1),
      endsAt: inDays(2),
      isRunning: true,
    });
  });

  it('given back when the event was cancelled: it ended then', () => {
    const event = { ...aRow().event, status: 'cancelled' };
    expect(only(aRow({ refundedAt: inDays(-0.5), event }))).toMatchObject({
      endsAt: inDays(-0.5),
      isRunning: false,
    });
  });

  it('the event moved closer and began: it ended with the start', () => {
    const event = { ...aRow().event, startsAt: inDays(-0.1) };
    expect(only(aRow({ event }))).toMatchObject({
      endsAt: inDays(-0.1),
      isRunning: false,
    });
  });

  it('ending exactly now it runs no more', () => {
    expect(only(aRow({ endsAt: now })).isRunning).toBe(false);
  });
});
