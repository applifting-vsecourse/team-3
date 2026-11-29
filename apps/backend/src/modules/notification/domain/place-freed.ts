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
