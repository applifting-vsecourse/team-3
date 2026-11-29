/**
 * „Příště“ (#548, PO-15): the next date after an event the viewer attended,
 * so they come back. Only its id, title and start: the app links to it.
 */
export type NextEvent = { id: string; title: string; startsAt: Date };

/** The attended event whose next date we look for. */
export type NextEventSource = {
  id: string;
  activityId: string;
  organizerId: string;
  /** A group's event looks within its group, anyone else's within its organizer. */
  groupId: string | null;
};

/** An upcoming event the viewer may see, as the repository finds it (`buildNextEventsWhere`). */
export type NextEventCandidate = NextEvent & {
  activityId: string;
  organizerUserId: string;
  groupId: string | null;
};

const inScope = (
  source: NextEventSource,
  candidate: NextEventCandidate,
): boolean =>
  source.groupId
    ? candidate.groupId === source.groupId
    : candidate.organizerUserId === source.organizerId;

/**
 * The next event for `source` out of `candidates`, which come soonest first:
 * the same group for a group's event, else the same organizer; the same
 * activity first, else the soonest of any. Null when there is none – the app
 * then shows nothing. One pass per source over one shared list, so Moje's
 * Proběhlé needs a single query for all its cards.
 */
export function pickNextEvent(
  source: NextEventSource,
  candidates: NextEventCandidate[],
): NextEvent | null {
  const inIt = candidates.filter(
    (candidate) => candidate.id !== source.id && inScope(source, candidate),
  );
  const next =
    inIt.find((candidate) => candidate.activityId === source.activityId) ??
    inIt[0];
  return next
    ? { id: next.id, title: next.title, startsAt: next.startsAt }
    : null;
}
