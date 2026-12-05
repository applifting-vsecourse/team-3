import type { PublicEventSort } from './event';

/**
 * Where a page of the public list ended (#374): the sort key of its last event.
 * The next page holds what comes after it in the same order, so events added or
 * gone before it shift nothing, as an offset would.
 */
export type EventCursor = {
  /** Topped events come first (#69); always false in a list that doesn't promote. */
  isPromoted: boolean;
  /** `popular`: the interest, `distance`: the exact distance in km, `date`: 0. */
  key: number;
  startsAt: Date;
  id: string;
};

/** The response header with the next page's `after`; missing on the last page. */
export const NEXT_CURSOR_HEADER = 'X-Next-Cursor';

export const encodeCursor = (cursor: EventCursor): string =>
  Buffer.from(
    JSON.stringify([
      cursor.isPromoted,
      cursor.key,
      cursor.startsAt.toISOString(),
      cursor.id,
    ]),
  ).toString('base64url');

/** Undefined for anything `encodeCursor` didn't make. */
export const decodeCursor = (value: string): EventCursor | undefined => {
  try {
    const parts: unknown = JSON.parse(
      Buffer.from(value, 'base64url').toString('utf8'),
    );
    if (!Array.isArray(parts)) return undefined;
    const [isPromoted, key, startsAt, id] = parts as unknown[];
    if (
      typeof isPromoted !== 'boolean' ||
      typeof key !== 'number' ||
      typeof startsAt !== 'string' ||
      Number.isNaN(Date.parse(startsAt)) ||
      typeof id !== 'string'
    ) {
      return undefined;
    }
    return { isPromoted, key, startsAt: new Date(startsAt), id };
  } catch {
    return undefined;
  }
};

/**
 * Whether an event at `position` comes after the cursor in the list's order:
 * topped first, then the most interest (`popular`) or the nearest (`distance`),
 * then soonest and by id – newest first in Proběhlé, except with `popular`
 * (`rankByInterest`).
 */
export const isAfterCursor = (
  position: EventCursor,
  cursor: EventCursor,
  { sort, past }: { sort: PublicEventSort; past?: boolean },
): boolean => {
  if (position.isPromoted !== cursor.isPromoted) return cursor.isPromoted;
  if (sort !== 'date' && position.key !== cursor.key) {
    return sort === 'popular'
      ? position.key < cursor.key
      : position.key > cursor.key;
  }
  const direction = past && sort !== 'popular' ? -1 : 1;
  const time = position.startsAt.getTime() - cursor.startsAt.getTime();
  if (time !== 0) return time * direction > 0;
  if (position.id === cursor.id) return false;
  return (position.id > cursor.id ? 1 : -1) * direction > 0;
};
