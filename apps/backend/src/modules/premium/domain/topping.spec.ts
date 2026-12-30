import { STARTER_TOPPINGS } from './starter';
import {
  pickToppingSource,
  toppingBalance,
  toppingEndsAt,
  toppingRefusal,
  type ToppingEvent,
} from './topping';

const now = new Date('2026-11-29T10:00:00.000Z');
const inDays = (days: number): Date =>
  new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

describe('toppingEndsAt (#69)', () => {
  it('3 days from now', () => {
    expect(toppingEndsAt(now, inDays(10))).toEqual(inDays(3));
  });

  it('never after the event starts', () => {
    expect(toppingEndsAt(now, inDays(1))).toEqual(inDays(1));
  });
});

describe('toppingBalance', () => {
  it('Plus: 3 a month minus the used ones, plus the bought ones', () => {
    expect(
      toppingBalance({
        plan: 'plus',
        usedFromPlanThisMonth: 1,
        creditedFromPlanThisMonth: 0,
        starterUsed: STARTER_TOPPINGS,
        purchasedPaid: 2,
        purchasedUsed: 1,
      }),
    ).toEqual({ fromPlan: 2, starter: 0, purchased: 1, total: 3 });
  });

  it('Plus: a topping of November given back in December counts to December (4 there)', () => {
    expect(
      toppingBalance({
        plan: 'plus',
        usedFromPlanThisMonth: 3,
        creditedFromPlanThisMonth: 1,
        starterUsed: STARTER_TOPPINGS,
        purchasedPaid: 0,
        purchasedUsed: 0,
      }),
    ).toEqual({ fromPlan: 1, starter: 0, purchased: 0, total: 1 });
  });

  it('Free: only the bought ones', () => {
    expect(
      toppingBalance({
        plan: 'free',
        usedFromPlanThisMonth: 0,
        creditedFromPlanThisMonth: 0,
        starterUsed: STARTER_TOPPINGS,
        purchasedPaid: 1,
        purchasedUsed: 0,
      }),
    ).toEqual({ fromPlan: 0, starter: 0, purchased: 1, total: 1 });
  });

  it('every account starts with the free ones, on Free and beside Plus', () => {
    const untouched = {
      usedFromPlanThisMonth: 0,
      creditedFromPlanThisMonth: 0,
      starterUsed: 0,
      purchasedPaid: 1,
      purchasedUsed: 0,
    };
    expect(toppingBalance({ ...untouched, plan: 'free' })).toEqual({
      fromPlan: 0,
      starter: STARTER_TOPPINGS,
      purchased: 1,
      total: STARTER_TOPPINGS + 1,
    });
    expect(toppingBalance({ ...untouched, plan: 'plus' })).toEqual({
      fromPlan: 3,
      starter: STARTER_TOPPINGS,
      purchased: 1,
      total: STARTER_TOPPINGS + 4,
    });
  });

  it('a used free one is gone for good, the month never refills it', () => {
    expect(
      toppingBalance({
        plan: 'free',
        usedFromPlanThisMonth: 0,
        creditedFromPlanThisMonth: 0,
        starterUsed: 1,
        purchasedPaid: 0,
        purchasedUsed: 0,
      }).starter,
    ).toBe(STARTER_TOPPINGS - 1);
  });

  it('never below zero (a Plus month used up, then Free again)', () => {
    expect(
      toppingBalance({
        plan: 'plus',
        usedFromPlanThisMonth: 5,
        creditedFromPlanThisMonth: 0,
        starterUsed: STARTER_TOPPINGS,
        purchasedPaid: 0,
        purchasedUsed: 0,
      }),
    ).toEqual({ fromPlan: 0, starter: 0, purchased: 0, total: 0 });
  });
});

describe('pickToppingSource', () => {
  it.each([
    [{ fromPlan: 1, starter: 3, purchased: 2, total: 6 }, 'plan'],
    [{ fromPlan: 0, starter: 3, purchased: 2, total: 5 }, 'starter'],
    [{ fromPlan: 0, starter: 0, purchased: 2, total: 2 }, 'purchased'],
    [{ fromPlan: 0, starter: 0, purchased: 0, total: 0 }, null],
  ])(
    'the plan’s first (they expire), then the free ones, the bought ones last: %o → %s',
    (balance, source) => {
      expect(pickToppingSource(balance)).toBe(source);
    },
  );
});

describe('toppingRefusal', () => {
  const event: ToppingEvent = {
    organizerUserId: 'org',
    status: 'published',
    visibility: 'public',
    startsAt: inDays(5),
    promotedUntil: null,
  };

  it('the organizer may top a published event ahead', () => {
    expect(toppingRefusal(event, 'org', now)).toBeNull();
  });

  it.each(['members', 'private'])(
    'a %s event can not be topped: it never shows in the lists a topping lifts',
    (visibility) => {
      expect(toppingRefusal({ ...event, visibility }, 'org', now)).toBe(
        'EVENT_NOT_PUBLIC',
      );
    },
  );

  it('a topping that ended may be followed by another', () => {
    expect(
      toppingRefusal({ ...event, promotedUntil: inDays(-1) }, 'org', now),
    ).toBeNull();
  });

  it.each([
    ['someone else (also a group’s admin)', event, 'admin', 'NOT_ORGANIZER'],
    [
      'a cancelled event',
      { ...event, status: 'cancelled' },
      'org',
      'EVENT_NOT_PUBLISHED',
    ],
    [
      'a deactivated event',
      { ...event, status: 'hidden' },
      'org',
      'EVENT_NOT_PUBLISHED',
    ],
    ['a started event', { ...event, startsAt: now }, 'org', 'EVENT_STARTED'],
    [
      'an event topped already',
      { ...event, promotedUntil: inDays(2) },
      'org',
      'ALREADY_PROMOTED',
    ],
  ])('refuses %s', (_, candidate, userId, refusal) => {
    expect(toppingRefusal(candidate, userId, now)).toBe(refusal);
  });
});
