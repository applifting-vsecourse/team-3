import { missingToMinimum, takenPlaces } from '@/modules/event/domain/capacity';
import type { PersonNameRow } from '@/modules/person/domain/person-name';
import { compareCzech } from '@/shared/text/czech-order';

/**
 * Měsíc v kostce: what one's events of a month (or a year) say about them. Pure, so who gets
 * which persona and what counts can be tested without a database.
 */

export type RecapActivity = {
  id: string;
  slug: string;
  name: string;
  category: { slug: string; icon: string };
};

/** An event of the period as the repository loads it. */
export type RecapEventRecord = {
  id: string;
  title: string;
  startsAt: Date;
  endsAt: Date | null;
  minParticipants: number;
  offAppCount: number;
  approvedCount: number;
  activity: RecapActivity;
  locality: { id: string; slug: string; name: string };
  lat: number;
  lng: number;
  visibility: 'public' | 'private' | 'members';
  /** The others with an approved place whose account still exists; never me. */
  people: PersonNameRow[];
};

/** Which persona, in the order they are tried: the rarer one says more. */
export const RECAP_PERSONAS = [
  'organizer',
  'couch',
  'starter',
  'partner',
  'explorer',
  'team',
  'early',
  'night',
  'weekend',
  'regular',
] as const;
export type RecapPersona = (typeof RECAP_PERSONAS)[number];

export type RecapNumbers = {
  events: number;
  /** Whole hours of the events that say when they end; null when none does. */
  hours: number | null;
  activities: number;
};

export type RecapCrewMember = { person: PersonNameRow; together: number };

export type RecapOrganizing = {
  organized: number;
  /** How many of them reached their minimum, so they took place. */
  held: number;
  /** The places taken at those, off the app too; whoever came twice counts twice. */
  people: number;
  unfilled: number;
  /** Of the unfilled ones, those topping could have shown to more people: only public ones. */
  toppable: number;
};

const TEAM_SPORTS = 'tymove-sporty';
const HOUR_MS = 3600_000;

/** People came, so it took place: the rule the rating has too. */
export const wasHeld = (
  event: Pick<
    RecapEventRecord,
    'minParticipants' | 'approvedCount' | 'offAppCount'
  >,
): boolean => missingToMinimum(event.minParticipants, event) === 0;

export function recapNumbers(
  events: readonly RecapEventRecord[],
): RecapNumbers {
  const lengths = events.flatMap(({ startsAt, endsAt }) =>
    endsAt ? [endsAt.getTime() - startsAt.getTime()] : [],
  );
  const hours = lengths.reduce((sum, length) => sum + length, 0) / HOUR_MS;
  return {
    events: events.length,
    hours: lengths.length > 0 ? Math.max(1, Math.round(hours)) : null,
    activities: new Set(events.map(({ activity }) => activity.id)).size,
  };
}

/** The most frequent first; a tie in Czech order, so a reload doesn't change it. */
function byFrequency<T extends { id: string; name: string }>(
  items: readonly T[],
): { item: T; count: number }[] {
  const counts = new Map<string, { item: T; count: number }>();
  for (const item of items) {
    const found = counts.get(item.id);
    if (found) found.count += 1;
    else counts.set(item.id, { item, count: 1 });
  }
  return [...counts.values()].sort(
    (a, b) => b.count - a.count || compareCzech(a.item.name, b.item.name),
  );
}

export type RecapActivityCount = { activity: RecapActivity; count: number };

/** What I did and how many times, the most frequent first. */
export const activityCounts = (
  events: readonly RecapEventRecord[],
): RecapActivityCount[] =>
  byFrequency(events.map(({ activity }) => activity)).map(
    ({ item, count }) => ({ activity: item, count }),
  );

export const topLocality = (
  events: readonly RecapEventRecord[],
): { id: string; slug: string; name: string; count: number } | null => {
  const top = byFrequency(events.map(({ locality }) => locality))[0];
  if (!top) return null;
  return { ...top.item, count: top.count };
};

/** „Poprvé“: activities of the period I was never at before, each once, in the order I tried them. */
export function firstTimeActivities(
  events: readonly RecapEventRecord[],
  knownActivityIds: ReadonlySet<string>,
): RecapActivity[] {
  const fresh = new Map<string, RecapActivity>();
  for (const { activity } of events) {
    if (!knownActivityIds.has(activity.id)) fresh.set(activity.id, activity);
  }
  return [...fresh.values()];
}

/** Who I met and at how many events, the most frequent first. */
export function crewOf(events: readonly RecapEventRecord[]): RecapCrewMember[] {
  const crew = new Map<string, RecapCrewMember>();
  for (const { people } of events) {
    for (const person of people) {
      const member = crew.get(person.id);
      if (member) member.together += 1;
      else crew.set(person.id, { person, together: 1 });
    }
  }
  return [...crew.values()].sort(
    (a, b) =>
      b.together - a.together ||
      compareCzech(a.person.nickname, b.person.nickname),
  );
}

export function organizingOf(
  events: readonly RecapEventRecord[],
): RecapOrganizing {
  const held = events.filter(wasHeld);
  const unfilled = events.filter((event) => !wasHeld(event));
  return {
    organized: events.length,
    held: held.length,
    people: held.reduce((sum, event) => sum + takenPlaces(event), 0),
    unfilled: unfilled.length,
    toppable: unfilled.filter(({ visibility }) => visibility === 'public')
      .length,
  };
}

const pragueClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Europe/Prague',
  weekday: 'short',
  hour: '2-digit',
  hour12: false,
});

function startOf({ startsAt }: RecapEventRecord): {
  hour: number;
  isWeekend: boolean;
} {
  const parts = pragueClock.formatToParts(startsAt);
  const get = (type: string): string =>
    parts.find((part) => part.type === type)?.value ?? '';
  return {
    // some environments format midnight as "24"
    hour: Number(get('hour')) % 24,
    isWeekend: ['Sat', 'Sun'].includes(get('weekday')),
  };
}

/**
 * The persona of the period, the first of `RECAP_PERSONAS` that fits. „Most“ is over a half, so
 * one event out of two names nobody. A regular is whoever went more than once with no pattern.
 * The couch is only for a month of nothing: whoever organized, even in vain, didn't lie on it.
 */
export function personaOf(
  events: readonly RecapEventRecord[],
  organizing: RecapOrganizing,
  kind: 'month' | 'year' = 'month',
): RecapPersona {
  const yearly = kind === 'year';
  if (organizing.held >= 2 && (!yearly || organizing.held >= events.length / 2))
    return 'organizer';
  if (events.length === 0 && organizing.organized === 0) return 'couch';
  if (events.length <= 1) return 'starter';
  const isMost = (fits: (event: RecapEventRecord) => boolean): boolean =>
    events.filter(fits).length > events.length / 2;
  const closest = crewOf(events)[0];
  // two events together are a coincidence as much as a habit, three are not
  if (closest && closest.together >= 3 && closest.together >= events.length / 2)
    return 'partner';
  const different = new Set(events.map(({ activity }) => activity.id)).size;
  if (different >= (yearly ? 6 : 3)) return 'explorer';
  if (isMost(({ activity }) => activity.category.slug === TEAM_SPORTS))
    return 'team';
  if (isMost((event) => startOf(event).hour < 9)) return 'early';
  if (isMost((event) => startOf(event).hour >= 19)) return 'night';
  if (isMost((event) => startOf(event).isWeekend)) return 'weekend';
  return 'regular';
}

/** Rok v kostce: how many events each month had, January first. */
export function eventsByMonth(events: readonly RecapEventRecord[]): number[] {
  const months = new Array<number>(12).fill(0);
  const monthOf = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Prague',
    month: 'numeric',
  });
  for (const { startsAt } of events) {
    months[Number(monthOf.format(startsAt)) - 1] += 1;
  }
  return months;
}

const pragueDay = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Europe/Prague',
  day: 'numeric',
});

/** The days of the month I was somewhere, in order, each once: the month's calendar. */
export const eventDays = (events: readonly RecapEventRecord[]): number[] =>
  [
    ...new Set(
      events.map(({ startsAt }) => Number(pragueDay.format(startsAt))),
    ),
  ].sort((a, b) => a - b);
