import {
  pragueDayOf,
  startOfPragueDay,
} from '@/modules/event/domain/prague-day';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** „Nové akce po týdnech“ (Figma S-03): this week and the seven before it. */
export const STATS_WEEKS = 8;
/** „Nejčastější aktivity“ and „Kde se pořádá“: the top five each. */
export const STATS_TOP = 5;
/** „Vyřízeno do 2 dnů“ and „cíl do 2 dnů“ (Figma S-03). */
export const RESOLUTION_GOAL_HOURS = 48;

/**
 * Monday 00:00 in Prague of the week the instant is in (Figma S-03: weeks start on Monday,
 * „13.10.“ is the Monday of the week) – calendar days, so a change of time doesn't move it.
 */
export const startOfPragueWeek = (instant: Date, weeksLater = 0): Date => {
  const day = pragueDayOf(instant);
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  const sinceMonday = (weekday + 6) % 7;
  return startOfPragueDay(day, weeksLater * 7 - sinceMonday);
};

/** `days` × 24 h back: „za 7 dní“, „za 30 dní“. */
export const daysAgo = (now: Date, days: number): Date =>
  new Date(now.getTime() - days * DAY_MS);

/**
 * The weeks of „Nové akce po týdnech“, oldest first, each with how many events were created
 * in it. The current week counts so far.
 */
export const weeklyCounts = (
  createdAts: readonly Date[],
  now: Date,
): { weekStart: Date; count: number }[] => {
  const weeks = Array.from({ length: STATS_WEEKS }, (_, index) =>
    startOfPragueWeek(now, index - (STATS_WEEKS - 1)),
  );
  const counts = weeks.map(() => 0);
  for (const at of createdAts) {
    // the last week that started at or before it
    for (let i = weeks.length - 1; i >= 0; i--) {
      if (at.getTime() >= weeks[i].getTime()) {
        counts[i]++;
        break;
      }
    }
  }
  return weeks.map((weekStart, i) => ({ weekStart, count: counts[i] }));
};

type Resolved = { createdAt: Date; resolvedAt: Date };

/**
 * „Vyřízení nahlášení“ and „Vyřízeno do 2 dnů“ (Figma S-03): of the reports closed in the
 * period (an intervention or a dismissal), the average time from report to decision in hours,
 * and how many were closed within two days. Null average without any.
 */
export const resolutionStats = (
  reports: readonly Resolved[],
): { averageHours: number | null; total: number; withinGoal: number } => {
  if (reports.length === 0)
    return { averageHours: null, total: 0, withinGoal: 0 };
  const hours = reports.map(
    ({ createdAt, resolvedAt }) =>
      (resolvedAt.getTime() - createdAt.getTime()) / HOUR_MS,
  );
  return {
    averageHours: hours.reduce((sum, h) => sum + h, 0) / hours.length,
    total: reports.length,
    withinGoal: hours.filter((h) => h <= RESOLUTION_GOAL_HOURS).length,
  };
};

/** The top `STATS_TOP` by count, the larger first, ties by name (Czech order). */
export const topByCount = (
  rows: readonly { name: string; count: number }[],
): { name: string; count: number }[] =>
  [...rows]
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'cs'))
    .slice(0, STATS_TOP);

/**
 * „Kde se pořádá“ (Figma S-03: Praha, Brno, Ostrava…): a district counts to its city, so the
 * counts per locality are summed by the top locality (the one without a parent).
 */
export const countsByCity = (
  rows: readonly { localityId: string; count: number }[],
  localities: ReadonlyMap<string, { name: string; parentId: string | null }>,
): { name: string; count: number }[] => {
  const cityOf = (id: string): string | null => {
    let current = localities.get(id);
    // two levels today; the guard keeps a broken chain from looping
    for (let depth = 0; current?.parentId && depth < 5; depth++) {
      current = localities.get(current.parentId);
    }
    return current?.name ?? null;
  };
  const sums = new Map<string, number>();
  for (const { localityId, count } of rows) {
    const city = cityOf(localityId);
    if (city) sums.set(city, (sums.get(city) ?? 0) + count);
  }
  return topByCount([...sums].map(([name, count]) => ({ name, count })));
};
