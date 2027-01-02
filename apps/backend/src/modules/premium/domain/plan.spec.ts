import {
  PAYMENT_TYPE_OF,
  planOf,
  planPeriodStart,
  planRefill,
  plusAfterPayment,
  plusMonthsOf,
  plusValidUntilAfterPayment,
  PRICES,
  productOf,
  PRODUCTS,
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

  it('a month of Plus costs more than one promotion, less than what it holds', () => {
    expect(PRICES.plus).toBeGreaterThan(PRICES.promotion);
    expect(PRICES.plus).toBeLessThan(3 * PRICES.topping + PRICES.promotion);
  });
});

describe('plusAfterPayment', () => {
  const bought = at('2026-10-22T10:00:00.000Z');

  it('bought for the first time: Plus starts now', () => {
    expect(plusAfterPayment(null, bought, 1)).toEqual({
      startedAt: bought,
      validUntil: at('2026-11-22T11:00:00.000Z'),
    });
  });

  it('extended before it ends: the start stays, so does the day of the refill', () => {
    const plus = plusAfterPayment(null, bought, 1);
    expect(plusAfterPayment(plus, at('2026-11-10T09:00:00.000Z'), 1)).toEqual({
      startedAt: bought,
      validUntil: at('2026-12-22T11:00:00.000Z'),
    });
  });

  it('bought again after it ended: a new start', () => {
    const again = at('2026-12-05T09:00:00.000Z');
    const plus = plusAfterPayment(null, bought, 1);
    expect(plusAfterPayment(plus, again, 1)).toEqual({
      startedAt: again,
      validUntil: at('2027-01-05T09:00:00.000Z'),
    });
  });
});

describe('the month of Plus: planPeriodStart and planRefill', () => {
  const startedAt = at('2026-10-22T10:00:00.000Z');
  const aYear = { startedAt, validUntil: at('2027-10-22T10:00:00.000Z') };

  it('bought 22. 10.: the 1st of the month changes nothing, the refill is on 22. 11.', () => {
    const now = at('2026-11-01T12:00:00.000Z');
    expect(planPeriodStart(aYear, now)).toEqual(startedAt);
    expect(planRefill('plus', aYear, now)).toEqual({
      refillsAt: at('2026-11-22T11:00:00.000Z'),
      refillsIfExtendedAt: null,
    });
  });

  it('from the refill on a new month runs', () => {
    const refill = at('2026-11-22T11:00:00.000Z');
    expect(planPeriodStart(aYear, new Date(refill.getTime() - 1))).toEqual(
      startedAt,
    );
    expect(planPeriodStart(aYear, refill)).toEqual(refill);
    expect(planRefill('plus', aYear, refill).refillsAt).toEqual(
      at('2026-12-22T11:00:00.000Z'),
    );
  });

  it('bought on the 31st: the last day of a shorter month, then the 31st again', () => {
    const plus = {
      startedAt: at('2027-01-31T10:00:00.000Z'),
      validUntil: at('2028-01-31T10:00:00.000Z'),
    };
    const february = at('2027-02-28T10:00:00.000Z');
    expect(
      planRefill('plus', plus, at('2027-02-10T10:00:00.000Z')).refillsAt,
    ).toEqual(february);
    expect(planPeriodStart(plus, at('2027-03-30T10:00:00.000Z'))).toEqual(
      february,
    );
    // summer time since 28. 3.
    expect(planRefill('plus', plus, february).refillsAt).toEqual(
      at('2027-03-31T09:00:00.000Z'),
    );
  });

  it.each(['2026-10-01T08:00:00.000Z', '2026-10-22T08:00:00.000Z'])(
    'one month of Plus is one refill, whenever it was bought (%s)',
    (bought) => {
      const plus = plusAfterPayment(null, at(bought), 1);
      const periods = new Set<number>();
      for (
        let time = plus.startedAt.getTime();
        time < plus.validUntil.getTime();
        time += 60 * 60 * 1000
      ) {
        periods.add(planPeriodStart(plus, new Date(time)).getTime());
      }
      expect(periods.size).toBe(1);
    },
  );

  it('Plus ends first: no refill, and when it would come if extended', () => {
    const plus = plusAfterPayment(null, startedAt, 1);
    const now = at('2026-11-10T09:00:00.000Z');
    const november = at('2026-11-22T11:00:00.000Z');
    expect(planRefill('plus', plus, now)).toEqual({
      refillsAt: null,
      refillsIfExtendedAt: november,
    });
    expect(planRefill('plus', plusAfterPayment(plus, now, 1), now)).toEqual({
      refillsAt: november,
      refillsIfExtendedAt: null,
    });
  });

  it('Free never refills', () => {
    const none = { refillsAt: null, refillsIfExtendedAt: null };
    const now = at('2027-11-01T09:00:00.000Z');
    expect(planRefill('free', null, now)).toEqual(none);
    expect(planRefill('free', aYear, now)).toEqual(none);
  });
});
