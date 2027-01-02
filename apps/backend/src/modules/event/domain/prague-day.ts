const PRAGUE_TZ = 'Europe/Prague';
const MINUTE_IN_MS = 60 * 1000;

/** Date.UTC for any year: Date.UTC itself reads years 0–99 as 1900–1999. */
const utc = (
  year: number,
  monthIndex: number,
  date: number,
  hours = 0,
  minutes = 0,
): number => {
  const instant = new Date(0);
  instant.setUTCFullYear(year, monthIndex, date);
  instant.setUTCHours(hours, minutes);
  return instant.getTime();
};

/** Prague's offset from UTC in minutes at the given instant (handles summer time). */
const pragueOffsetMinutes = (instant: number): number => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: PRAGUE_TZ,
    // hour12 instead of hourCycle: the backend compiles with lib ES2017, which lacks hourCycle
    hour12: false,
    era: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(new Date(instant));
  const part = (type: string): string | undefined =>
    parts.find((p) => p.type === type)?.value;
  const get = (type: string): number => Number(part(type));
  // year 0 is "1 BC" in the Gregorian calendar
  const year = part('era') === 'BC' ? 1 - get('year') : get('year');
  // some environments format midnight as "24" with hour12: false
  const asUtc = utc(
    year,
    get('month') - 1,
    get('day'),
    get('hour') % 24,
    get('minute'),
  );
  return Math.round((asUtc - instant) / MINUTE_IN_MS);
};

/**
 * Midnight at the start of a Prague calendar day ("2026-10-25") as a UTC instant, or of the
 * day `daysLater` calendar days after it – calendar days, not × 24 h, so a change of time in
 * between doesn't move it by an hour (the rating window, #66).
 * Prague switches clocks at 2–3 a.m., so midnight always exists and is unambiguous.
 */
export const startOfPragueDay = (day: string, daysLater = 0): Date =>
  pragueMidnight(day, daysLater);

/** Start of the Prague day after `day` — the exclusive upper bound of an inclusive range. */
export const startOfNextPragueDay = (day: string): Date =>
  pragueMidnight(day, 1);

/**
 * Prague midnight `daysLater` days after `day`. Works on numbers, not on a
 * "YYYY-MM-DD" string: the day after 9999-12-31 is in year 10000, which
 * toISOString writes as "+010000-01-01".
 */
const pragueMidnight = (day: string, daysLater: number): Date => {
  const [year, month, date] = day.split('-').map(Number);
  const midnightUtc = utc(year, month - 1, date + daysLater);
  const firstGuess =
    midnightUtc - pragueOffsetMinutes(midnightUtc) * MINUTE_IN_MS;
  return new Date(midnightUtc - pragueOffsetMinutes(firstGuess) * MINUTE_IN_MS);
};

/**
 * The same Prague wall-clock time `months` calendar months later; a day the month lacks is its
 * last one (31. 1. + 1 is the end of February). By Prague's calendar, not UTC's: 22. 10. at
 * 0:30 is still 21. 10. in UTC, and a month later would fall on 21. 11.
 */
export const addPragueMonths = (instant: Date, months: number): Date => {
  const time = instant.getTime();
  // the offset is read to the minute, so the seconds would round it off
  const wholeMinute = Math.floor(time / MINUTE_IN_MS) * MINUTE_IN_MS;
  const wall = new Date(time + pragueOffsetMinutes(wholeMinute) * MINUTE_IN_MS);
  const date = wall.getUTCDate();
  wall.setUTCDate(1);
  wall.setUTCMonth(wall.getUTCMonth() + months);
  const lastDate = new Date(
    Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth() + 1, 0),
  ).getUTCDate();
  wall.setUTCDate(Math.min(date, lastDate));
  const rest = wall.getTime() % MINUTE_IN_MS;
  const wallMinute = wall.getTime() - rest;
  const firstGuess =
    wallMinute - pragueOffsetMinutes(wallMinute) * MINUTE_IN_MS;
  return new Date(
    wallMinute - pragueOffsetMinutes(firstGuess) * MINUTE_IN_MS + rest,
  );
};

// sortable "YYYY-MM-DD" of an instant in Prague
const pragueDayKey = new Intl.DateTimeFormat('en-CA', {
  timeZone: PRAGUE_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The Prague calendar day ("2026-11-08") an instant falls on, whatever the server's zone. */
export const pragueDayOf = (instant: Date): string =>
  pragueDayKey.format(instant);

/** Midnight that started the Prague day `instant` falls on, e.g. for a daily limit (#194). */
export const startOfPragueDayOf = (instant: Date): Date =>
  startOfPragueDay(pragueDayOf(instant));

/** "YYYY-MM-DD" of the UTC calendar day of `instant`. */
const formatUtcDay = (instant: Date): string => {
  const pad = (value: number, length = 2): string =>
    String(value).padStart(length, '0');
  return `${pad(instant.getUTCFullYear(), 4)}-${pad(instant.getUTCMonth() + 1)}-${pad(instant.getUTCDate())}`;
};

/** The day `days` days after `day` (calendar arithmetic, no time zone). */
const addDays = (day: string, days: number): string => {
  const [year, month, date] = day.split('-').map(Number);
  return formatUtcDay(new Date(utc(year, month - 1, date + days)));
};

/**
 * „Tento víkend“ (#182) as inclusive Prague days: Saturday and Sunday of this
 * week. On Saturday it is today and tomorrow, on Sunday just today; Monday
 * to Friday the coming Saturday and Sunday.
 */
export const pragueWeekendOf = (
  now: Date,
): { dateFrom: string; dateTo: string } => {
  const today = pragueDayOf(now);
  const [year, month, date] = today.split('-').map(Number);
  // 0 = Sunday … 6 = Saturday
  const weekday = new Date(utc(year, month - 1, date)).getUTCDay();
  if (weekday === 0) return { dateFrom: today, dateTo: today };
  const saturday = addDays(today, 6 - weekday);
  return { dateFrom: saturday, dateTo: addDays(saturday, 1) };
};
