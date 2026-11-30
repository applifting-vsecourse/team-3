import { wouldOverfill } from '@/modules/event/domain/capacity';
import { NotifiedEvent } from './notification';

/**
 * Whether a place on the event can be taken right now (PO-08, #547): it
 * hasn't started and the approved plus the people off the app (#556) are
 * fewer than its maximum. Checked when the upozornění goes out, not when the
 * place was freed: if somebody joined in between and took it, nobody is told.
 * (A cancelled or deactivated event has nobody to tell: `claimWaitlist` reads
 * published ones.)
 */
export const hasFreePlace = (
  event: Pick<
    NotifiedEvent,
    'startsAt' | 'approvedCount' | 'offAppCount' | 'maxParticipants'
  >,
  now: Date,
): boolean =>
  event.startsAt > now && !wouldOverfill(event.maxParticipants, event, 1);
