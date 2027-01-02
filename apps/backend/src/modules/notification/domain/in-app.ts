import { formatShortWhen } from './format-when';
import {
  groupMemberRemovedText,
  inviteJoinedText,
  removedByGroupText,
  whatChanged,
} from './messages';
import {
  EventNotification,
  FriendNotification,
  GroupInviteJoinedNotification,
  GroupMemberRemovedNotification,
  GroupRequestNotification,
  NotifiedAnnouncement,
  NotifiedEvent,
  NotifiedEventMessage,
  NotifiedGroup,
  RatingNotification,
} from './notification';

/**
 * The kinds of upozornění in the centre (#86), as the `notification_type`
 * enum stores them; the rows of `docs/navrh-upozorneni.md`.
 */
export type InAppType =
  | 'request_received'
  | 'participant_joined'
  | 'participant_left'
  | 'participant_removed'
  | 'request_approved'
  | 'request_rejected'
  | 'request_expired'
  | 'event_changed'
  | 'event_cancelled'
  | 'event_hidden'
  | 'event_hidden_organizer'
  | 'event_message'
  | 'group_announcement'
  | 'group_join_request'
  | 'group_request_approved'
  | 'group_request_rejected'
  | 'group_admin_granted'
  | 'group_deactivated'
  | 'group_member_removed'
  | 'group_member_blocked'
  | 'group_invite_joined'
  | 'friend_request'
  | 'friend_accepted'
  | 'event_rated'
  | 'participant_rated'
  | 'friend_invite_joined'
  | 'participant_reminder'
  | 'organizer_reminder'
  | 'friend_invite_joined_request'
  | 'place_freed'
  | 'place_assigned'
  | 'event_promoted'
  | 'event_repeated';

export type InAppTargetType = 'event' | 'group' | 'user';

/**
 * One upozornění as every recipient of it gets it: what it says and where it
 * leads. `actorId`: the person its text names when it leads elsewhere (a
 * request, a sign-up), so deleting their account deletes it too (B-080).
 */
export type InAppMessage = {
  type: InAppType;
  targetType: InAppTargetType;
  targetId: string;
  text: string;
  actorId?: string;
};

const quoted = (title: string): string => `„${title}“`;

/**
 * The short line in the centre for something that happened to an event.
 * It is the first line of the matching e-mail (its preview, #177), so the
 * two read as one, and like the e-mails it names no gender: „už na akci
 * nejde“, not „se odhlásil/a“.
 */
export const composeEventInApp = (
  notification: EventNotification,
  event: NotifiedEvent,
  person: { name: string } | null,
): InAppMessage => {
  const title = quoted(event.title);
  const name = person?.name ?? 'Někdo';
  const about = (
    type: InAppType,
    text: string,
    actorId?: string,
  ): InAppMessage => ({
    type,
    targetType: 'event',
    targetId: event.id,
    text,
    ...(actorId ? { actorId } : {}),
  });
  switch (notification.type) {
    case 'request-received':
      return about(
        'request_received',
        `${name} se chce zúčastnit akce ${title}.`,
        notification.applicantId,
      );
    case 'participant-joined':
      return about(
        'participant_joined',
        `${name} jde na akci ${title}.`,
        notification.participantId,
      );
    case 'participant-left':
      return about(
        'participant_left',
        notification.reason === 'removed'
          ? removedByGroupText(name, title)
          : `${name} už na akci ${title} nejde.`,
        notification.participantId,
      );
    case 'participant-removed':
      // no gender and nobody named: the detail says the rest
      return about(
        'participant_removed',
        `Tvoje přihláška na akci ${title} byla odebrána.`,
      );
    case 'request-decided':
      return notification.outcome === 'approved'
        ? about(
            'request_approved',
            `Tvoje žádost o účast na akci ${title} byla schválena.`,
          )
        : notification.outcome === 'expired'
          ? about(
              'request_expired',
              `Akce ${title} začala dřív, než byla tvoje žádost vyřízená.`,
            )
          : about(
              'request_rejected',
              `Tvoje žádost o účast na akci ${title} nebyla přijata.`,
            );
    case 'event-changed':
      return about(
        'event_changed',
        `U akce ${title} ${whatChanged(notification.change)}.`,
      );
    case 'event-cancelled':
      return about('event_cancelled', `Akce ${title} byla zrušena.`);
    case 'event-hidden':
      return about(
        'event_hidden_organizer',
        // no gender: who decided is the team's „Správa“, not one man (QA-A051)
        `Akce ${title} je skrytá správou HobbyHubu. Důvod: ${notification.reason}`,
      );
    case 'event-hidden-participants':
      return about('event_hidden', `Akce ${title} už není dostupná.`);
    case 'place-freed':
      return about('place_freed', `Na akci ${title} se uvolnilo místo.`);
    case 'place-assigned':
      return about(
        'place_assigned',
        `Máš místo na akci ${title}, uvolnilo se pro tebe.`,
      );
    case 'event-repeated':
      return about(
        'event_repeated',
        `${name} pořádá další termín akce ${title}, ${formatShortWhen(event.startsAt)}. Minule to bylo i s tebou.`,
        event.organizerId,
      );
  }
};

/**
 * The same change or cancellation for someone who saved the event and isn't
 * going (#80, Figma C-07): the line says it is the one they saved.
 */
export const composeSaverInApp = (
  notification: Extract<
    EventNotification,
    { type: 'event-changed' | 'event-cancelled' }
  >,
  event: NotifiedEvent,
): InAppMessage => {
  const title = quoted(event.title);
  return notification.type === 'event-changed'
    ? {
        type: 'event_changed',
        targetType: 'event',
        targetId: event.id,
        text: `U uložené akce ${title} ${whatChanged(notification.change)}.`,
      }
    : {
        type: 'event_cancelled',
        targetType: 'event',
        targetId: event.id,
        text: `Uložená akce ${title} byla zrušena.`,
      };
};

/** The organizer's message (#176): its subject, at its event. */
export const composeEventMessageInApp = (
  message: NotifiedEventMessage,
): InAppMessage => ({
  type: 'event_message',
  targetType: 'event',
  targetId: message.event.id,
  text: `Nová zpráva k akci ${quoted(message.event.title)}: ${message.subject}`,
});

/** A group announcement (#194): its subject, at its group. */
export const composeAnnouncementInApp = (
  announcement: NotifiedAnnouncement,
): InAppMessage => ({
  type: 'group_announcement',
  targetType: 'group',
  targetId: announcement.group.id,
  text: `Nové oznámení ve skupině ${quoted(announcement.group.name)}: ${announcement.subject}`,
});

/**
 * Someone joined through an admin's invite, the shared link or a personal one (#352): the admins hear who is new, as they
 * would have approved a request. The name as an admin sees it (#346).
 */
export const composeGroupInviteJoinedInApp = (
  notification: GroupInviteJoinedNotification,
  group: NotifiedGroup,
  person: { name: string } | null,
): InAppMessage => ({
  type: 'group_invite_joined',
  targetType: 'group',
  targetId: group.id,
  text: `${person?.name ?? 'Někdo'} je nově ve skupině ${quoted(group.name)} přes pozvánku.`,
  actorId: notification.userId,
});

/** A request to join a group (#86): to its admins, and the decision to the applicant. */
export const composeGroupRequestInApp = (
  notification: GroupRequestNotification,
  group: NotifiedGroup,
  person: { name: string } | null,
): InAppMessage => {
  const name = quoted(group.name);
  const about = (type: InAppType, text: string): InAppMessage => ({
    type,
    targetType: 'group',
    targetId: group.id,
    text,
  });
  if (notification.type === 'group-join-request') {
    return {
      ...about(
        'group_join_request',
        `${person?.name ?? 'Někdo'} chce do skupiny ${name}.`,
      ),
      actorId: notification.applicantId,
    };
  }
  if (notification.outcome === 'admin') {
    return about('group_admin_granted', `Jsi teď správce skupiny ${name}.`);
  }
  if (notification.outcome === 'ended') {
    // nobody decided it: the group ended, the request with it (QA-A097)
    return about(
      'group_request_rejected',
      `Skupina ${name} skončila, tvoje žádost o vstup se zrušila.`,
    );
  }
  return notification.outcome === 'approved'
    ? about(
        'group_request_approved',
        `Tvoje žádost o vstup do skupiny ${name} byla schválena.`,
      )
    : about(
        'group_request_rejected',
        `Tvoje žádost o vstup do skupiny ${name} nebyla přijata.`,
      );
};

/**
 * An admin removed or blocked the user (#63). „Správa skupiny“, not „Správce“: the app
 * doesn't know the admin's gender (as `approverSentence` on the group page). The group's page says the rest:
 * „Přidat se“ again after a removal, „Do skupiny se nemůžeš znovu přidat“
 * after a block.
 */
export const composeGroupMemberRemovedInApp = (
  notification: GroupMemberRemovedNotification,
  group: NotifiedGroup,
): InAppMessage => ({
  type:
    notification.outcome === 'blocked'
      ? 'group_member_blocked'
      : 'group_member_removed',
  targetType: 'group',
  targetId: group.id,
  text: groupMemberRemovedText(notification, group),
});

/** The group is no longer active (#463): its page says so. */
export const composeGroupDeactivatedInApp = (
  group: NotifiedGroup,
): InAppMessage => ({
  type: 'group_deactivated',
  targetType: 'group',
  targetId: group.id,
  text: `Skupina ${quoted(group.name)} už není aktivní.`,
});

/**
 * Friends (#307): a request names who asks, an acceptance who accepted, an
 * invite (#406) who joined through it; all point at that person
 * (their profile, where a request is decided).
 */
export const composeFriendInApp = (
  notification: FriendNotification,
  person: { id: string; name: string },
): InAppMessage =>
  notification.type === 'friend-invite-joined'
    ? {
        // its own type while it carries the request: it goes away with it (#430, review #564)
        type:
          notification.friendship === 'requested'
            ? 'friend_invite_joined_request'
            : 'friend_invite_joined',
        targetType: 'user',
        targetId: person.id,
        text: inviteJoinedText(person.name, notification.friendship),
      }
    : notification.type === 'friend-request'
      ? {
          type: 'friend_request',
          targetType: 'user',
          targetId: person.id,
          text: `${person.name} ti posílá žádost o přátelství.`,
        }
      : {
          type: 'friend_accepted',
          targetType: 'user',
          targetId: person.id,
          text: `${person.name} a ty jste teď přátelé.`,
        };

/**
 * A new rating (PO 26. 11.: „Když mě někdo ohodnotil, nepřišla mi k tomu notifikace.“): the
 * organizer hears their event got one, a participant that the organizer rated them. Without
 * the author's name – the rating is about the event, and the words stay gender-neutral.
 */
export const composeRatingInApp = (
  notification: RatingNotification,
  event: { id: string; title: string },
): InAppMessage =>
  notification.type === 'event-rated'
    ? {
        type: 'event_rated',
        targetType: 'event',
        targetId: event.id,
        text: `Tvoje akce ${quoted(event.title)} má nové hodnocení.`,
      }
    : {
        type: 'participant_rated',
        targetType: 'event',
        targetId: event.id,
        text: `Máš nové hodnocení od organizátora akce ${quoted(event.title)}.`,
      };

/**
 * A promoted event (#104) to the people it fits: the same interest, living near. Says why it is
 * there, never „reklama“, and names nobody.
 */
export const composePromotionInApp = (event: {
  id: string;
  title: string;
  startsAt: Date;
}): InAppMessage => ({
  type: 'event_promoted',
  targetType: 'event',
  targetId: event.id,
  text: `Promovaná akce podle tvých zájmů kousek od tebe: ${quoted(event.title)}, ${formatShortWhen(event.startsAt)}`,
});

/**
 * Where a click on the upozornění leads, in the frontend. The organizer's
 * kinds lead to the event's detail, to the anchor of its „Správa akce“ where
 * the request or the list is (#557: no separate management page);
 * a group admin's to the group's; friends to the person. Null = it leads nowhere.
 */
export const notificationPath = (
  type: InAppType,
  targetId: string,
): string | null => {
  const id = encodeURIComponent(targetId);
  switch (type) {
    case 'request_received':
      return `/akce/${id}#zadosti`;
    case 'participant_joined':
    case 'participant_left':
      return `/akce/${id}#ucastnici`;
    case 'participant_removed':
    case 'request_approved':
    case 'request_rejected':
    case 'request_expired':
    case 'event_changed':
    case 'event_cancelled':
    case 'event_message':
    case 'participant_reminder':
    case 'organizer_reminder':
    case 'place_freed':
    case 'place_assigned':
    case 'event_promoted':
    case 'event_repeated':
      return `/akce/${id}`;
    // the event is the superadmin's only now, Moje included: nothing to open, the text says all
    case 'event_hidden_organizer':
    case 'event_hidden':
      return null;
    // group_invite_joined: the new member is in the management's list (#352)
    case 'group_join_request':
    case 'group_admin_granted':
    case 'group_invite_joined':
      return `/skupiny/${id}/sprava`;
    case 'group_request_approved':
    case 'group_request_rejected':
    case 'group_announcement':
    case 'group_deactivated':
    case 'group_member_removed':
    case 'group_member_blocked':
      return `/skupiny/${id}`;
    // the profile of whoever asks: to see who it is, and decide there
    case 'friend_request':
    case 'friend_accepted':
    case 'friend_invite_joined':
    case 'friend_invite_joined_request':
      return `/uzivatele/${id}`;
    case 'event_rated':
      return `/akce/${id}#hodnoceni`;
    case 'participant_rated':
      return '/profil';
  }
};
