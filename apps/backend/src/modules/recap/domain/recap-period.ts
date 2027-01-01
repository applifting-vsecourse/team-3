import {
  pragueDayOf,
  startOfPragueDay,
} from '@/modules/event/domain/prague-day';

/** „2026-11“ is a month, „2026“ a year (Rok v kostce). */
export type RecapPeriod = {
  key: string;
  kind: 'month' | 'year';
  /** Prague midnights: `from` inclusive, `to` exclusive. */
  from: Date;
  to: Date;
};

/** How many past months one can go back to. */
export const RECAP_MONTHS = 12;

const MONTH = /^(20\d{2})-(0[1-9]|1[0-2])$/;
const YEAR = /^20\d{2}$/;

const pad = (month: number): string => String(month).padStart(2, '0');

const monthKey = (year: number, month: number): string =>
  month < 1 ? `${year - 1}-${pad(month + 12)}` : `${year}-${pad(month)}`;

/** Null for anything that isn't a month or a year. */
export function parseRecapPeriod(key: string): RecapPeriod | null {
  const month = MONTH.exec(key);
  if (month) {
    const [year, number] = [Number(month[1]), Number(month[2])];
    const next =
      number === 12 ? `${year + 1}-01` : `${year}-${pad(number + 1)}`;
    return {
      key,
      kind: 'month',
      from: startOfPragueDay(`${key}-01`),
      to: startOfPragueDay(`${next}-01`),
    };
  }
  if (YEAR.test(key)) {
    return {
      key,
      kind: 'year',
      from: startOfPragueDay(`${key}-01-01`),
      to: startOfPragueDay(`${Number(key) + 1}-01-01`),
    };
  }
  return null;
}

/** The month that ended last: in December „2026-11“. */
export function lastRecapMonth(now: Date): string {
  const [year, month] = pragueDayOf(now).split('-').map(Number);
  return monthKey(year, month - 1);
}

/** The same kind of period just before: what the comparison uses. */
export function previousPeriod(period: RecapPeriod): RecapPeriod {
  const [year, month] = period.key.split('-').map(Number);
  const key =
    period.kind === 'year' ? String(year - 1) : monthKey(year, month - 1);
  return parseRecapPeriod(key)!;
}

/** Over, and the account was already there for a part of it. */
export function hasRecap(
  period: RecapPeriod,
  registeredAt: Date,
  now: Date,
): boolean {
  return period.to <= now && registeredAt < period.to;
}

/** The ended months and years the account was there for, the latest first. */
export function recapPeriods(
  registeredAt: Date,
  now: Date,
): { months: string[]; years: string[] } {
  const [year, month] = pragueDayOf(now).split('-').map(Number);
  const isShown = (key: string): boolean =>
    hasRecap(parseRecapPeriod(key)!, registeredAt, now);
  const months = Array.from({ length: RECAP_MONTHS }, (_, index) => {
    const back = month - 1 - index;
    return monthKey(year, back);
  }).filter(isShown);
  const years = [String(year - 1), String(year - 2)].filter(isShown);
  return { months, years };
}

const pragueHour = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Europe/Prague',
  hour: '2-digit',
  hour12: false,
});

/** The first three days of a month from 9:00 on the 1st, Prague time: when recaps go out. */
export function isRecapDelivery(now: Date): boolean {
  const day = Number(pragueDayOf(now).slice(8));
  const hour = Number(pragueHour.format(now)) % 24;
  return day <= 3 && (day > 1 || hour >= 9);
}
