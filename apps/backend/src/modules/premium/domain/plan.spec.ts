import {
  nextRefillAt,
  PAYMENT_TYPE_OF,
  planOf,
  plusMonthsOf,
  plusValidUntilAfterPayment,
  PRICES,
  PRODUCTS,
  productOf,
  pragueMonthOf,
  startOfNextPragueMonth,
  startOfPragueMonth,
} from './plan';

const at = (iso: string): Date => new Date(iso);

describe('planOf (#354)', () => {
  const now = at('2026-11-29T10:00:00.000Z');

  it('Plus while a paid month lasts', () => {
    expect(planOf(at('2026-12-29T10:00:00.000Z'), now, true)).toBe('plus');
  });

  it.each([
    ['never paid', null, true],
    ['the month ran out', at('2026-11-29T09:59:59.000Z'), true],
    ['it ends exactly now', now, true],
    ['the paid plan is switched off', at('2026-12-29T10:00:00.000Z'), false],
  ])('Free when %s', (_, validUntil, isEnabled) => {
    expect(planOf(validUntil, now, isEnabled)).toBe('free');
  });
});

describe('Prague months', () => {
  it('the month is Prague’s: 30. 11. 23:30 UTC is already December there', () => {
    expect(pragueMonthOf(at('2026-11-30T22:59:00.000Z'))).toBe('2026-11');
    expect(pragueMonthOf(at('2026-11-30T23:00:00.000Z'))).toBe('2026-12');
  });

  it('the month starts at Prague midnight of the 1st', () => {
    expect(startOfPragueMonth(at('2026-12-01T09:00:00.000Z'))).toEqual(
      at('2026-11-30T23:00:00.000Z'),
    );
    expect(startOfPragueMonth(at('2026-06-10T12:00:00.000Z'))).toEqual(
      at('2026-05-31T22:00:00.000Z'),
    );
  });

  it('the refill is Prague midnight of the next month, also over the new year', () => {
    expect(startOfNextPragueMonth(at('2026-11-15T12:00:00.000Z'))).toEqual(
      at('2026-11-30T23:00:00.000Z'),
    );
    expect(startOfNextPragueMonth(at('2026-12-31T12:00:00.000Z'))).toEqual(
      at('2026-12-31T23:00:00.000Z'),
    );
    // summer time: midnight is 22:00 UTC
    expect(startOfNextPragueMonth(at('2026-06-10T12:00:00.000Z'))).toEqual(
      at('2026-06-30T22:00:00.000Z'),
    );
  });
});

describe('plusValidUntilAfterPayment', () => {
  const now = at('2026-11-29T10:00:00.000Z');

  it('a calendar month from now', () => {
    expect(plusValidUntilAfterPayment(null, now)).toEqual(
      at('2026-12-29T10:00:00.000Z'),
    );
  });

  it('paying early adds the month after the running one, no day lost', () => {
    expect(
      plusValidUntilAfterPayment(at('2026-12-10T08:00:00.000Z'), now),
    ).toEqual(at('2027-01-10T08:00:00.000Z'));
  });

  it('an ended month counts from now', () => {
    expect(
      plusValidUntilAfterPayment(at('2026-10-01T08:00:00.000Z'), now),
    ).toEqual(at('2026-12-29T10:00:00.000Z'));
  });

  it('31. 1. + a month is the last day of February', () => {
    expect(
      plusValidUntilAfterPayment(null, at('2027-01-31T10:00:00.000Z')),
    ).toEqual(at('2027-02-28T10:00:00.000Z'));
  });

  it('a year: 12 calendar months from now', () => {
    expect(plusValidUntilAfterPayment(null, now, 12)).toEqual(
      at('2027-11-29T10:00:00.000Z'),
    );
  });

  it('a year paid early: from the end of the running period, no day lost', () => {
    expect(
      plusValidUntilAfterPayment(at('2026-12-10T08:00:00.000Z'), now, 12),
    ).toEqual(at('2027-12-10T08:00:00.000Z'));
  });

  it('a year from 29. 2. ends on 28. 2.', () => {
    expect(
      plusValidUntilAfterPayment(null, at('2028-02-29T10:00:00.000Z'), 12),
    ).toEqual(at('2029-02-28T10:00:00.000Z'));
  });
});

describe('products and payment types (#354)', () => {
  it('every product maps to its own type and back', () => {
    for (const product of PRODUCTS) {
      expect(productOf(PAYMENT_TYPE_OF[product])).toBe(product);
    }
  });

  it('a month of Plus adds 1 month, a year 12, a topping or promotion none', () => {
    expect(plusMonthsOf('subscription')).toBe(1);
    expect(plusMonthsOf('subscription_year')).toBe(12);
    expect(plusMonthsOf('promotion')).toBe(0);
    expect(plusMonthsOf('event_promotion')).toBe(0);
  });

  it('a year costs ten months: 2 months free', () => {
    expect(PRICES.plus_year).toBe(PRICES.plus * 10);
  });
});

describe('nextRefillAt', () => {
  const now = at('2026-11-29T10:00:00.000Z');
  const december = at('2026-11-30T23:00:00.000Z');

  it('Plus lasting into the next month refills at its start', () => {
    expect(nextRefillAt('plus', at('2026-12-29T10:00:00.000Z'), now)).toEqual(
      december,
    );
  });

  it('Plus ending before then: no refill (the profile says until when it lasts)', () => {
    expect(
      nextRefillAt('plus', at('2026-11-30T20:00:00.000Z'), now),
    ).toBeNull();
  });

  it('Free never refills', () => {
    expect(nextRefillAt('free', null, now)).toBeNull();
  });
});
