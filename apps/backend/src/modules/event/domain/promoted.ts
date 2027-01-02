import type { PublicEventFilters } from './event';

/**
 * Topování (#69): a topped event is on top of the lists until its `promotedUntil`, never after
 * it starts, and only while it is published (cancelling clears it anyway, `EventRepository`).
 */
export const isPromotedAt = (
  event: { promotedUntil: Date | null; startsAt: Date; status: string },
  now: Date,
): boolean =>
  event.status === 'published' &&
  event.promotedUntil !== null &&
  event.promotedUntil > now &&
  event.startsAt > now;

/** Until when the event's topping and promotion run; null for what doesn't run. */
export type EventPlacement = {
  promotedUntil: Date | null;
  recommendedUntil: Date | null;
  /** People got the running promotion's upozornění: cancelling the event won't give it back. */
  hasPromotionReachedPeople: boolean;
};

/**
 * What the organizer sees of the event they pay for: until when it is topped and promoted.
 * `promotions` are the running ones, the last to end first. A promotion shows the event only
 * while it is published and ahead, the same as a topping.
 */
export const placementOf = (
  event: {
    promotedUntil: Date | null;
    startsAt: Date;
    status: string;
    promotions: readonly { endsAt: Date; notifiedCount: number }[];
  },
  now: Date,
): EventPlacement => {
  // The organizer may have moved the start closer since paying.
  const untilStart = (end: Date | null): Date | null =>
    end && end > event.startsAt ? event.startsAt : end;
  const promotion =
    event.status === 'published' && event.startsAt > now
      ? event.promotions[0]
      : undefined;
  return {
    promotedUntil: isPromotedAt(event, now)
      ? untilStart(event.promotedUntil)
      : null,
    recommendedUntil: untilStart(promotion?.endsAt ?? null),
    hasPromotionReachedPeople: (promotion?.notifiedCount ?? 0) > 0,
  };
};

/**
 * Whether a list puts topped events first (#69): an upcoming list with a place — a locality, an
 * okolí or a map area. Without one it is all of Czechia, e.g. the nearest events of an empty
 * locality (#299, by distance, 5 of them): a topped event 200 km away would push out the ones
 * 8 km away. Proběhlé is never topped.
 */
export const isPromotingList = (filters: PublicEventFilters): boolean =>
  !filters.past &&
  Boolean(filters.localityId || filters.radiusKm || filters.bbox);

/**
 * Topped events first, each part in the order it came (soonest, nearest, most interest…): the
 * sort is stable. The card says „Topováno“, so the order explains itself (#354).
 */
export const promotedFirst = <T extends { isPromoted: boolean }>(
  events: readonly T[],
): T[] => [
  ...events.filter((event) => event.isPromoted),
  ...events.filter((event) => !event.isPromoted),
];

/**
 * The list's events with the topped ones that matched the same filters but were cut off by
 * the limit (a topped event a month away would otherwise never reach the first page), topped
 * first, at most `limit`. Each id once. A list that doesn't promote (`isPromotingList`) keeps
 * its own order and gets nothing added.
 */
export const withPromoted = <T extends { id: string; isPromoted: boolean }>(
  events: readonly T[],
  promoted: readonly T[],
  limit: number,
  isPromoting: boolean,
): T[] => {
  if (!isPromoting) return events.slice(0, limit);
  const seen = new Set(events.map((event) => event.id));
  const extra = promoted.filter(
    (event) => event.isPromoted && !seen.has(event.id),
  );
  return promotedFirst([...events, ...extra]).slice(0, limit);
};
