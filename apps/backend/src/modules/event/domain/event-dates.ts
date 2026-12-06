// toISOString() after the year 9999 (UTC) is „+010000-…“, which comes back
// from the database as a date nothing can read
export const LAST_STORABLE_TIME = Date.UTC(9999, 11, 31, 23, 59, 59, 999);

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * How far ahead an event may start and how long it may last (QA-A029). Without them an end in
 * the year 9999 made an event „probíhá“ for ever. Meetup caps an event at 14 days; a hobby
 * meet-up planned more than two years ahead is a typo. The form allows an end within a day.
 */
export const MAX_START_AHEAD_DAYS = 730;
export const MAX_EVENT_DAYS = 14;

/** A start too far ahead, in Czech for the form; null when fine. */
export const startAheadProblem = (startsAt: Date, now: Date): string | null =>
  startsAt.getTime() > now.getTime() + MAX_START_AHEAD_DAYS * DAY_MS
    ? 'Termín může být nejvýš 2 roky dopředu.'
    : null;

/** An event too long, in Czech for the form; null when fine or without an end. */
export const durationProblem = (
  startsAt: Date,
  endsAt: Date | null | undefined,
): string | null =>
  endsAt && endsAt.getTime() - startsAt.getTime() > MAX_EVENT_DAYS * DAY_MS
    ? `Akce může trvat nejvýš ${MAX_EVENT_DAYS} dní.`
    : null;
