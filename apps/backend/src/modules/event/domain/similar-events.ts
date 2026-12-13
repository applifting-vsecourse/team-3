import type { PublicEvent } from './event';

/** At most this many „Podobné akce“ under an event's detail (#351). */
export const SIMILAR_EVENTS_SHOWN = 4;

/** What „similar“ is measured against: the event whose detail is open, once the viewer may see it. */
export type SimilarSource = {
  id: string;
  activityId: string;
  categoryId: string;
  lat: number;
  lng: number;
};

/**
 * The first, cheaper look: only this far around the event, which the database can narrow by its
 * box. Enough when it holds `SIMILAR_EVENTS_SHOWN` events of the same activity (`isSettledNear`).
 */
export const SIMILAR_NEAR_KM = 25;

const otherSameActivity = (
  source: SimilarSource,
  candidates: readonly PublicEvent[],
): PublicEvent[] =>
  candidates.filter(
    (event) =>
      event.id !== source.id && event.activity.id === source.activityId,
  );

/**
 * Whether the events near the source already give the whole answer: with enough of the same
 * activity close by, no farther event can come before them (the same activity goes first, each
 * part by distance), so the scan of the whole category isn't needed.
 */
export function isSettledNear(
  source: SimilarSource,
  nearCandidates: readonly PublicEvent[],
  limit: number = SIMILAR_EVENTS_SHOWN,
): boolean {
  return otherSameActivity(source, nearCandidates).length >= limit;
}

/**
 * „Podobné akce“ (#351): out of the upcoming events of the same category, the ones of the same
 * activity go before the rest, each part by distance from the source's place (sorted here: a
 * list with a radius puts topped events first, #69). Never the event itself. The caller has
 * already left out cancelled and past events, members-only events outside the viewer's groups
 * and a group that blocked the viewer.
 */
export function pickSimilarEvents(
  source: SimilarSource,
  candidates: readonly PublicEvent[],
  limit: number = SIMILAR_EVENTS_SHOWN,
): PublicEvent[] {
  const others = [...candidates]
    .filter((event) => event.id !== source.id)
    .sort(
      (a, b) =>
        (a.distanceKm ?? Number.POSITIVE_INFINITY) -
        (b.distanceKm ?? Number.POSITIVE_INFINITY),
    );
  const sameActivity = others.filter(
    (event) => event.activity.id === source.activityId,
  );
  const sameCategory = others.filter(
    (event) => event.activity.id !== source.activityId,
  );
  return [...sameActivity, ...sameCategory].slice(0, limit);
}
