import { NotifiedEvent } from './notification';

/**
 * Whether a place on the event can be taken right now (PO-08, #547): it
 * hasn't started and has fewer approved participants than its maximum.
 * Checked when the upozornění goes out, not when the place was freed: if
 * somebody joined in between and took it, nobody is told. (A cancelled or
 * deactivated event has nobody to tell: `claimWaitlist` reads published ones.)
 */
export const hasFreePlace = (
  event: Pick<NotifiedEvent, 'startsAt' | 'approvedCount' | 'maxParticipants'>,
  now: Date,
): boolean =>
  event.startsAt > now &&
  (event.maxParticipants === null ||
    event.approvedCount < event.maxParticipants);

/**
 * How often one waiting user may hear of a freed place (PO-08, review #550):
 * places freed one by one – three people leaving in ten minutes – are one
 * upozornění, not three. A place freed later than this is news again.
 */
export const PLACE_FREED_COOLDOWN_MS = 30 * 60 * 1000;

/** Who was told at or after this moment is not told again now. */
export const placeFreedCutoff = (now: Date): Date =>
  new Date(now.getTime() - PLACE_FREED_COOLDOWN_MS);
