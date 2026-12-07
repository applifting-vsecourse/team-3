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
 * A request asked again after a decision on the earlier one (approved, then left, then asked
 * again) is a new request to decide, not a repeat (QA-A207): the decisions the applicant got.
 */
/**
 * Joining after leaving (or leaving after joining) is news, not a repeat (review #694): the
 * organizer's last upozornění would otherwise say „X už na akci nejde“ while X goes.
 */
export const BROKEN_BY: Partial<Record<InAppType, InAppType[]>> = {
  participant_joined: ['participant_left'],
  participant_left: ['participant_joined'],
};

export const DECISIONS_ON: Partial<Record<InAppType, InAppType[]>> = {
  request_received: ['request_approved', 'request_rejected'],
  group_join_request: ['group_request_approved', 'group_request_rejected'],
};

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
