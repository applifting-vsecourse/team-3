import { InAppType } from './in-app';

/**
 * The upozornění that wait for their recipient (N13, #596, decided 6. 12.): a request to my
 * event, to my group, for my friendship (also after joining by my invite), and a place freed
 * on a full event I wait for. Only these raise the bell's number and stand under „Čeká na
 * tebe“; the rest is news.
 */
export const ACTIONABLE_TYPES = [
  'request_received',
  'group_join_request',
  'friend_request',
  'friend_invite_joined_request',
  'place_freed',
] as const satisfies readonly InAppType[];
export type ActionableType = (typeof ACTIONABLE_TYPES)[number];

/** An actionable upozornění as stored: what it is about and who asked. */
export type ActionCandidate = {
  type: ActionableType;
  /** The event, the group, or for a friendship the person who asked. */
  targetId: string;
  /** Who asked to join an event or a group; null on the others. */
  actorId: string | null;
};

/**
 * What still waits for the recipient now, from the requests' own tables. Nobody blocked asks
 * (their requests are out of every list, QA-A110).
 */
export type OpenActions = {
  /** `eventId:userId` of pending requests to events the recipient organizes now, not started. */
  eventRequests: ReadonlySet<string>;
  /** `groupId:userId` of pending requests to active groups the recipient is an admin of now. */
  groupRequests: ReadonlySet<string>;
  /** Who has a pending friendship request to the recipient. */
  friendRequestsFrom: ReadonlySet<string>;
  /** Events, not started, the recipient still waits on and that have a free place now. */
  waitlistedEvents: ReadonlySet<string>;
};

/**
 * What the buttons in a „Čeká na tebe“ row decide (N13, #596): whose request, to what. A freed
 * place has none: the row only leads to the event.
 */
export type WaitingDecision = {
  kind: 'event' | 'group' | 'friend';
  /** The event or the group; for a friendship the person who asked. */
  targetId: string;
  /** Who asked. */
  userId: string;
};

/** The decision a waiting upozornění offers, null when it has none or doesn't know who asked. */
export function decisionFor(
  candidate: ActionCandidate,
): WaitingDecision | null {
  const { targetId, actorId } = candidate;
  switch (candidate.type) {
    case 'request_received':
      return actorId === null
        ? null
        : { kind: 'event', targetId, userId: actorId };
    case 'group_join_request':
      return actorId === null
        ? null
        : { kind: 'group', targetId, userId: actorId };
    case 'friend_request':
    case 'friend_invite_joined_request':
      return { kind: 'friend', targetId, userId: targetId };
    case 'place_freed':
      return null;
  }
}

export const pairKey = (targetId: string, userId: string): string =>
  `${targetId}:${userId}`;

/**
 * The one request an upozornění is about. A request withdrawn and sent again, or a place freed
 * twice, writes a second upozornění about the same thing: only the newest of them counts.
 */
const subjectKey = (candidate: ActionCandidate): string => {
  switch (candidate.type) {
    case 'friend_request':
    case 'friend_invite_joined_request':
      return `friend:${candidate.targetId}`;
    default:
      return `${candidate.type}:${candidate.targetId}:${candidate.actorId ?? ''}`;
  }
};

/** The waiting ones, one per request, the newest kept; `candidates` come newest first. */
export function stillWaiting<T extends ActionCandidate>(
  candidates: T[],
  open: OpenActions,
): T[] {
  const seen = new Set<string>();
  return candidates.filter((candidate) => {
    if (!isWaiting(candidate, open)) return false;
    const key = subjectKey(candidate);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Whether it still waits: a request nobody decided yet (decided elsewhere, withdrawn or the
 * event started → no longer), a place one still waits on. An upozornění can't tell this
 * itself: it stays as it was written.
 */
export function isWaiting(
  candidate: ActionCandidate,
  open: OpenActions,
): boolean {
  switch (candidate.type) {
    case 'request_received':
      return (
        candidate.actorId !== null &&
        open.eventRequests.has(pairKey(candidate.targetId, candidate.actorId))
      );
    case 'group_join_request':
      return (
        candidate.actorId !== null &&
        open.groupRequests.has(pairKey(candidate.targetId, candidate.actorId))
      );
    case 'friend_request':
    case 'friend_invite_joined_request':
      return open.friendRequestsFrom.has(candidate.targetId);
    case 'place_freed':
      return open.waitlistedEvents.has(candidate.targetId);
  }
}
