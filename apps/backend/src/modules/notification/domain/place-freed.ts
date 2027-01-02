import { wouldOverfill } from '@/modules/event/domain/capacity';
import { assignsFreedPlaces } from '@/modules/event/domain/waitlist';
import { EventNotification, NotifiedEvent } from './notification';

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

/**
 * Whether the waitlist hears of the free place. Not where the places are given by themselves
 * (#79): whoever waits and could have this one has it already.
 */
export const isPlaceToAnnounce = (
  event: Parameters<typeof hasFreePlace>[0] &
    Pick<NotifiedEvent, 'approvalMode'>,
  now: Date,
): boolean =>
  hasFreePlace(event, now) &&
  !assignsFreedPlaces(
    { approvalMode: event.approvalMode ?? 'open', startsAt: event.startsAt },
    now,
  );

/**
 * What goes out after a place on the event was freed (PO-08, #79): who got it from the waitlist
 * hears of it, and the organizer of them as of anyone who joins. `place-freed` always goes
 * with them: it tells the rest only where nobody gets a place by themselves.
 */
export const freedPlaceNews = (place: {
  eventId: string;
  assigned: readonly string[];
}): EventNotification[] => [
  ...place.assigned.flatMap((participantId): EventNotification[] => [
    { type: 'place-assigned', eventId: place.eventId, participantId },
    { type: 'participant-joined', eventId: place.eventId, participantId },
  ]),
  { type: 'place-freed', eventId: place.eventId },
];
