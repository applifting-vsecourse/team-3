import type { InAppType } from './in-app';
import type { Notification } from './notification';

/**
 * How long the organizer isn't told again of the same person doing the same at one event
 * (QA-A022): joining and leaving over and over sent a mail each time, with up to 500
 * characters of the person's own text. Meetup and Luma don't tell a host twice of the same
 * person's RSVP; the list of who's coming always shows the current state.
 */
export const REPEAT_WINDOW_MS = 24 * 60 * 60 * 1000;

export type RepeatKey = { type: InAppType; targetId: string; actorId: string };

/**
 * The kinds one person causes at an event or a group, with what makes two of them the same;
 * else null.
 */
export const repeatKeyOf = (notification: Notification): RepeatKey | null => {
  switch (notification.type) {
    case 'request-received':
      return {
        type: 'request_received',
        targetId: notification.eventId,
        actorId: notification.applicantId,
      };
    case 'participant-joined':
      return {
        type: 'participant_joined',
        targetId: notification.eventId,
        actorId: notification.participantId,
      };
    case 'participant-left':
      return {
        type: 'participant_left',
        targetId: notification.eventId,
        actorId: notification.participantId,
      };
    // the same loop with a group's request: ask, withdraw, ask again (QA-A166)
    case 'group-join-request':
      return {
        type: 'group_join_request',
        targetId: notification.groupId,
        actorId: notification.applicantId,
      };
    default:
      return null;
  }
};
