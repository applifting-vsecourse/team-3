import {
  hasRecap,
  isRecapDelivery,
  lastRecapMonth,
  parseRecapPeriod,
  previousPeriod,
  recapPeriods,
} from './recap-period';

describe('recap period', () => {
  it('a month runs from Prague midnight to Prague midnight', () => {
    expect(parseRecapPeriod('2026-11')).toEqual({
      key: '2026-11',
      kind: 'month',
      from: new Date('2026-10-31T23:00:00Z'),
      to: new Date('2026-11-30T23:00:00Z'),
    });
    // October starts in summer time and ends in winter time
    expect(parseRecapPeriod('2026-10')).toMatchObject({
      from: new Date('2026-09-30T22:00:00Z'),
      to: new Date('2026-10-31T23:00:00Z'),
    });
  });

  it('December ends with the year', () => {
    expect(parseRecapPeriod('2026-12')?.to).toEqual(
      new Date('2026-12-31T23:00:00Z'),
    );
    expect(parseRecapPeriod('2026')?.to).toEqual(
      new Date('2026-12-31T23:00:00Z'),
    );
  });

  it.each(['2026-13', '2026-00', '2026-1', 'listopad', '', '1999-11'])(
    '%p is no period',
    (key) => {
      expect(parseRecapPeriod(key)).toBeNull();
    },
  );

  it('the last month is the one that ended, by Prague time', () => {
    expect(lastRecapMonth(new Date('2026-12-30T12:00:00Z'))).toBe('2026-11');
    expect(lastRecapMonth(new Date('2027-01-05T12:00:00Z'))).toBe('2026-12');
    // 0:30 on 1. 12. in Prague is still November in UTC
    expect(lastRecapMonth(new Date('2026-11-30T23:30:00Z'))).toBe('2026-11');
  });

  it('compares January with December and a year with the year before', () => {
    expect(previousPeriod(parseRecapPeriod('2027-01')!).key).toBe('2026-12');
    expect(previousPeriod(parseRecapPeriod('2026')!).key).toBe('2025');
  });

  it('a running month has none, nor one before the registration', () => {
    const registered = new Date('2026-11-20T10:00:00Z');
    const now = new Date('2026-12-30T12:00:00Z');
    expect(hasRecap(parseRecapPeriod('2026-11')!, registered, now)).toBe(true);
    expect(hasRecap(parseRecapPeriod('2026-12')!, registered, now)).toBe(false);
    expect(hasRecap(parseRecapPeriod('2026-10')!, registered, now)).toBe(false);
  });

  it('lists the months and years the account was there for, the latest first', () => {
    expect(
      recapPeriods(
        new Date('2026-10-05T10:00:00Z'),
        new Date('2027-01-05T12:00:00Z'),
      ),
    ).toEqual({ months: ['2026-12', '2026-11', '2026-10'], years: ['2026'] });
    expect(
      recapPeriods(
        new Date('2026-12-05T10:00:00Z'),
        new Date('2026-12-30T12:00:00Z'),
      ),
    ).toEqual({ months: [], years: [] });
  });

  it.each([
    ['2026-12-01T07:59:00Z', false],
    ['2026-12-01T08:00:00Z', true],
    ['2026-12-03T22:00:00Z', true],
    ['2026-12-03T23:30:00Z', false],
    // midnight on the 2nd: past 9:00 on the 1st
    ['2026-12-01T23:00:00Z', true],
  ])('goes out from 9:00 on the 1st to the 3rd: %s %s', (now, expected) => {
    expect(isRecapDelivery(new Date(now))).toBe(expected);
  });
});
