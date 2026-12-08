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
 * „Podobné akce“ (#351): out of the upcoming public events of the same category — which
 * come nearest to the source first — the ones of the same activity go before the rest, each
 * group still by distance from the source's place. Never the event itself. The caller has
 * already left out cancelled and past events, members-only events outside the viewer's groups
 * and a group that blocked the viewer.
 */
export function pickSimilarEvents(
  source: SimilarSource,
  candidatesNearestFirst: readonly PublicEvent[],
  limit: number = SIMILAR_EVENTS_SHOWN,
): PublicEvent[] {
  const others = candidatesNearestFirst.filter(
    (event) => event.id !== source.id,
  );
  const sameActivity = others.filter(
    (event) => event.activity.id === source.activityId,
  );
  const sameCategory = others.filter(
    (event) => event.activity.id !== source.activityId,
  );
  return [...sameActivity, ...sameCategory].slice(0, limit);
}
