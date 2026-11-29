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
 * first, at most `limit`. Each id once.
 */
export const withPromoted = <T extends { id: string; isPromoted: boolean }>(
  events: readonly T[],
  promoted: readonly T[],
  limit: number,
): T[] => {
  const seen = new Set(events.map((event) => event.id));
  const extra = promoted.filter(
    (event) => event.isPromoted && !seen.has(event.id),
  );
  return promotedFirst([...events, ...extra]).slice(0, limit);
};
