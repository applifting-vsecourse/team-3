import { placementsOf, type Placement, type PlacementRow } from './placement';

const now = new Date('2026-10-22T10:00:00.000Z');
const inDays = (days: number): Date =>
  new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

type Event = PlacementRow['event'];

const anEvent = (overrides: Partial<Event> = {}): Event => ({
  id: 'e1',
  title: 'Deskovky',
  status: 'published',
  startsAt: inDays(5),
  cancelledAt: null,
  visibility: 'public',
  organizerUserId: 'org',
  minParticipants: 2,
  offAppCount: 0,
  imageKey: null,
  activity: { slug: 'deskove-hry' },
  participations: [],
  ...overrides,
});

const aRow = (overrides: Partial<PlacementRow> = {}): PlacementRow => ({
  id: 't1',
  startsAt: inDays(-1),
  endsAt: inDays(2),
  refundedAt: null,
  event: anEvent(),
  ...overrides,
});

/** One that ended two days ago. */
const anEnded = (overrides: Partial<PlacementRow> = {}): PlacementRow =>
  aRow({ startsAt: inDays(-5), endsAt: inDays(-2), ...overrides });

type Participation = PlacementRow['event']['participations'][number];

const approved = (userId: string, approvedAt: Date): Participation => ({
  userId,
  status: 'approved',
  approvedAt,
});
const pending = (userId: string): Participation => ({
  userId,
  status: 'pending',
  approvedAt: null,
});

const overview = (
  toppings: PlacementRow[],
  promotions: PlacementRow[] = [],
): Placement[] => placementsOf({ toppings, promotions }, 'org', now);

const only = (row: PlacementRow): Placement => overview([row])[0]!;

describe('placementsOf', () => {
  it('toppings and promotions together, the newest first', () => {
    const placements = overview(
      [
        aRow({ id: 't2', startsAt: inDays(-1) }),
        aRow({ id: 't1', startsAt: inDays(-9), endsAt: inDays(-6) }),
      ],
      [aRow({ id: 'p1', startsAt: inDays(-4), endsAt: inDays(-2) })],
    );

    expect(
      placements.map(({ id, kind, isRunning }) => [id, kind, isRunning]),
    ).toEqual([
      ['t2', 'topping', true],
      ['p1', 'promotion', false],
      ['t1', 'topping', false],
    ]);
  });

  it('the event is its id, title and what its picture is made of', () => {
    const event = anEvent({ imageKey: 'img1' });
    expect(only(aRow({ event }))).toEqual({
      id: 't1',
      kind: 'topping',
      event: {
        id: 'e1',
        title: 'Deskovky',
        imageKey: 'img1',
        activity: { slug: 'deskove-hry' },
      },
      startsAt: inDays(-1),
      endsAt: inDays(2),
      isRunning: true,
      isRefunded: false,
      isCutShort: false,
      newPeople: 0,
      pendingCount: 0,
      missingToMin: 2,
      canMakeVisible: false,
    });
  });

  it('given back when the event was cancelled: it ended then', () => {
    const event = anEvent({ status: 'cancelled' });
    expect(only(aRow({ refundedAt: inDays(-0.5), event }))).toMatchObject({
      endsAt: inDays(-0.5),
      isRunning: false,
      isRefunded: true,
      canMakeVisible: false,
    });
  });

  it('a promotion people heard of ends with the cancelled event and doesn’t go back', () => {
    const cancelledAt = inDays(-0.5);
    const event = anEvent({ status: 'cancelled', cancelledAt });
    expect(only(aRow({ endsAt: cancelledAt, event }))).toMatchObject({
      endsAt: cancelledAt,
      isRunning: false,
      isRefunded: false,
      isCutShort: true,
    });
    // over before the cancellation: it had its whole run
    expect(only(anEnded({ event })).isCutShort).toBe(false);
  });

  it('the event moved closer and began: it ended with the start', () => {
    const event = anEvent({ startsAt: inDays(-0.1) });
    expect(only(aRow({ event }))).toMatchObject({
      endsAt: inDays(-0.1),
      isRunning: false,
    });
  });

  it('ending exactly now it runs no more', () => {
    expect(only(aRow({ endsAt: now })).isRunning).toBe(false);
  });
});

describe('placementsOf: who joined meanwhile', () => {
  it('counts those approved from its start to its end, not before, not after', () => {
    const event = anEvent({
      participations: [
        approved('before', inDays(-6)),
        approved('first', inDays(-5)),
        approved('during', inDays(-3)),
        approved('last', inDays(-2)),
        approved('after', inDays(-1)),
      ],
    });

    expect(only(anEnded({ event })).newPeople).toBe(3);
  });

  it('a running one counts up to now', () => {
    const event = anEvent({
      participations: [
        approved('before', inDays(-2)),
        approved('during', inDays(-0.5)),
      ],
    });

    expect(only(aRow({ event })).newPeople).toBe(1);
  });

  it('leaves out the organizer and who only waits', () => {
    const event = anEvent({
      participations: [approved('org', inDays(-0.5)), pending('waiting')],
    });

    expect(only(aRow({ event }))).toMatchObject({
      newPeople: 0,
      pendingCount: 1,
    });
  });

  it('a refunded one counts only up to the cancelling', () => {
    const event = anEvent({
      status: 'cancelled',
      participations: [
        approved('during', inDays(-0.8)),
        approved('late', inDays(-0.2)),
      ],
    });

    expect(only(aRow({ refundedAt: inDays(-0.5), event })).newPeople).toBe(1);
  });

  it('requests wait only on an event still ahead', () => {
    const participations = [pending('a'), pending('b')];

    expect(
      only(aRow({ event: anEvent({ participations }) })).pendingCount,
    ).toBe(2);
    expect(
      only(
        anEnded({
          event: anEvent({ startsAt: inDays(-1), participations }),
        }),
      ).pendingCount,
    ).toBe(0);
    expect(
      only(anEnded({ event: anEvent({ status: 'cancelled', participations }) }))
        .pendingCount,
    ).toBe(0);
  });

  it('people outside the app count to the minimum, the organizer’s own place too', () => {
    const event = anEvent({
      minParticipants: 4,
      offAppCount: 1,
      participations: [approved('org', inDays(-9)), pending('waiting')],
    });

    expect(only(aRow({ event })).missingToMin).toBe(2);
  });
});

describe('placementsOf: an event handed over', () => {
  it('stays in my overview without what its organizer alone may see', () => {
    const event = anEvent({
      organizerUserId: 'other',
      minParticipants: 5,
      participations: [approved('guest', inDays(-0.5)), pending('waiting')],
    });

    expect(only(aRow({ event }))).toMatchObject({
      id: 't1',
      event: { id: 'e1', title: 'Deskovky' },
      isRunning: true,
      newPeople: null,
      pendingCount: 0,
      missingToMin: 0,
      canMakeVisible: false,
    });
  });
});

describe('placementsOf: „Zviditelnit akci“', () => {
  it('over, the event ahead and short of people: offered, and first', () => {
    const placements = overview(
      [aRow({ id: 'running', event: anEvent({ id: 'e2' }) })],
      [anEnded({ id: 'over' })],
    );

    expect(
      placements.map(({ id, canMakeVisible }) => [id, canMakeVisible]),
    ).toEqual([
      ['over', true],
      ['running', false],
    ]);
  });

  it('not while it still runs', () => {
    expect(only(aRow()).canMakeVisible).toBe(false);
  });

  it('not while something else runs on the event', () => {
    const placements = overview(
      [anEnded({ id: 'over' })],
      [aRow({ id: 'p1' })],
    );

    expect(placements.map(({ canMakeVisible }) => canMakeVisible)).toEqual([
      false,
      false,
    ]);
  });

  it('only the event’s latest one', () => {
    const placements = overview(
      [anEnded({ id: 'older', startsAt: inDays(-12), endsAt: inDays(-9) })],
      [anEnded({ id: 'newer' })],
    );

    expect(
      placements.map(({ id, canMakeVisible }) => [id, canMakeVisible]),
    ).toEqual([
      ['newer', true],
      ['older', false],
    ]);
  });

  it.each([
    ['the minimum is reached', anEvent({ minParticipants: 0 })],
    ['the event began', anEvent({ startsAt: inDays(-1) })],
    ['the event was cancelled', anEvent({ status: 'cancelled' })],
    ['only the group’s members see it', anEvent({ visibility: 'members' })],
    ['it is only through its link', anEvent({ visibility: 'private' })],
    ['a fellow admin organizes it', anEvent({ organizerUserId: 'other' })],
  ])('not when %s', (_, event) => {
    expect(only(anEnded({ event })).canMakeVisible).toBe(false);
  });
});
