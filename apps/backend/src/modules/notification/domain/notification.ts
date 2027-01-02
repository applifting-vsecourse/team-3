import type { EmailPreferences } from './email-preferences';

/**
 * A person an e-mail goes to. Their e-mail settings (PO-13) decide which
 * e-mails go; a missing one is on.
 */
export type Recipient = {
  id: string;
  name: string;
  email: string;
} & Partial<EmailPreferences>;

/** What the e-mails about an event need to know of it. */
export type NotifiedEvent = {
  id: string;
  title: string;
  startsAt: Date;
  endsAt: Date | null;
  address: string;
  /** Why the organizer cancelled it; null when it isn't cancelled. */
  cancelReason: string | null;
  approvedCount: number;
  /** People going outside the app (#556); they take places too. */
  offAppCount: number;
  maxParticipants: number | null;
  organizerId: string;
  /** The organizer wants an e-mail for each sign-up to the open event (#86). */
  emailOnJoin: boolean;
  /** With approval a freed place goes by the organizer's decision, not to who is first (#455). */
  approvalMode?: 'open' | 'approval';
};

/** What the e-mail of a group announcement needs to know of it (#194). */
export type NotifiedAnnouncement = {
  id: string;
  subject: string;
  body: string;
  senderId: string;
  group: { id: string; name: string };
};

/** What the e-mail of an organizer's message to the participants needs to know of it (#176). */
export type NotifiedEventMessage = {
  id: string;
  subject: string;
  body: string;
  senderId: string;
  event: { id: string; title: string };
};

/** When an event takes place. */
export type EventWhen = { startsAt: Date; endsAt: Date | null };

/**
 * What the organizer changed of the time or the place of an event: null for
 * what stayed. For the place, `from` and `to` are the addresses; they can be
 * equal when only the pin on the map moved.
 */
export type EventChange = {
  when: { from: EventWhen; to: EventWhen } | null;
  place: { from: string; to: string } | null;
  /**
   * CZK per person (#543): 0 = free, null = not given. Those signed up pay it,
   * so it is their news like the time and the place; the level is not.
   */
  price: { from: number | null; to: number | null } | null;
};

/**
 * Something that happened to an event or to somebody's place in it, and that
 * somebody should hear about (#177). The services raise these after the change
 * is written; `NotificationService` turns each into e-mails.
 *
 * To add a kind: add it here, say who gets it in
 * `NotificationService.audienceOf`, and say what it reads in `composeMessage`
 * (see the README).
 */
export type Notification =
  /** The organizer hears of a request waiting for them. */
  | {
      type: 'request-received';
      eventId: string;
      applicantId: string;
      /** What the applicant wrote with the request (#175). */
      message: string | null;
    }
  /**
   * The applicants hear whether their requests were approved or rejected — or
   * that the event started before the organizer decided them (#465).
   */
  | {
      type: 'request-decided';
      eventId: string;
      userIds: string[];
      outcome: 'approved' | 'rejected' | 'expired';
    }
  /**
   * Everyone with a place or a request hears the time or the place changed.
   * `byUserId`: who changed it; never told of it themselves, and the
   * organizer is told when it was someone else (a group's admin, the
   * superadmin; QA-A177).
   */
  | {
      type: 'event-changed';
      eventId: string;
      change: EventChange;
      byUserId?: string;
    }
  /**
   * Everyone with a place or a request hears the event is cancelled, and why.
   * `deactivatedGroupId`: cancelled with its group (B-051); the group's active
   * members heard „Skupina už není aktivní“ by e-mail, so they get this one
   * in the centre only (#463); so does the admin who deactivated it, who
   * did it themselves. `byUserId` as at event-changed (QA-A177).
   */
  | {
      type: 'event-cancelled';
      eventId: string;
      deactivatedGroupId?: string;
      byUserId?: string;
    }
  /**
   * The superadmin deactivated the event (#464, B-063): its organizer hears
   * why, by e-mail too; everyone with a place or a request only that it is
   * no longer available — the reason is between the superadmin and them.
   */
  | { type: 'event-hidden'; eventId: string; reason: string }
  | { type: 'event-hidden-participants'; eventId: string }
  /** The organizer hears somebody took a place in an open event (#86): in the centre always, by e-mail when they asked for it. */
  | { type: 'participant-joined'; eventId: string; participantId: string }
  /** The organizer hears a participant gave up their place. */
  | {
      type: 'participant-left';
      eventId: string;
      participantId: string;
      /** `removed`: the group's admins took the place, they didn't leave themselves (QA-A077). */
      reason?: 'removed';
    }
  /** A participant hears who manages the event removed them (#60, US-12). */
  | { type: 'participant-removed'; eventId: string; participantId: string }
  /** Somebody waiting for a place on the full event got the one that was freed (#79). */
  | { type: 'place-assigned'; eventId: string; participantId: string }
  /**
   * Everyone waiting for a place on the full event hears one is free (PO-08,
   * #547), where it isn't given to who waits longest (#79): with approval, or
   * less than a day before the start. Whoever joins first has it; nothing is
   * reserved, so the event is never overbooked.
   */
  | { type: 'place-freed'; eventId: string }
  /**
   * „Zopakovat akci“ with „Dát vědět lidem z minula“ (QA-A062): who took part in the past event
   * `fromEventId` hears of its next one, `eventId`, as Partiful's „Invite past guests“.
   */
  | { type: 'event-repeated'; eventId: string; fromEventId: string }
  /** Every active member of the group hears what its admin announced (#194). */
  | { type: 'group-announcement'; announcementId: string }
  /** Every approved participant hears what the organizer wrote them (#176). */
  | { type: 'event-message'; eventId: string; messageId: string }
  /** The admins of a closed group hear of a request to join it (#86). */
  | {
      type: 'group-join-request';
      groupId: string;
      applicantId: string;
      /** What the applicant wrote with the request (#175). */
      message: string | null;
    }
  /**
   * The applicant hears whether an admin let them in (#86); `admin`: a member
   * hears the group was handed over to them (#466).
   */
  | {
      type: 'group-request-decided';
      groupId: string;
      userId: string;
      /** `ended`: the group was deactivated with the request waiting (QA-A097). */
      outcome: 'approved' | 'rejected' | 'admin' | 'ended';
    }
  /**
   * A member hears an admin removed them from the group, or blocked them —
   * a member or an applicant (#63). In the centre and by e-mail, which no
   * switch turns off (decided 4. 12., as `group-deactivated`).
   */
  | {
      type: 'group-member-removed';
      groupId: string;
      userId: string;
      outcome: 'removed' | 'blocked';
    }
  /**
   * Every active member hears the group is no longer active (#463, B-051,
   * Figma E-01 type 10), except `byUserId`, the admin who deactivated it or
   * the only admin who deleted their account (#64).
   */
  | { type: 'group-deactivated'; groupId: string; byUserId: string }
  /**
   * The group's admins hear someone joined through the admins' invite link (#352): nobody
   * approved them, so this is how the admins learn who is new. In the centre only.
   */
  | { type: 'group-invite-joined'; groupId: string; userId: string }
  /** Somebody asks to be friends (#307, #86); a request sent again too. */
  | { type: 'friend-request'; fromId: string; toId: string }
  /** The one asked accepted: `fromId` accepted the request of `toId`. */
  | { type: 'friend-accepted'; fromId: string; toId: string }
  /** The organizer hears their event got a new rating (PO 26. 11.). */
  | { type: 'event-rated'; eventId: string }
  /** The participants hear the organizer rated them for the first time (PO 26. 11.). */
  | { type: 'participant-rated'; eventId: string; participantIds: string[] }
  /**
   * `fromId` signed up through the invite link of `toId` (#406), told once. `friendship`
   * (#554): `requested` when the onboarding's last step sent them a request, which waits for
   * `toId`; `friends` when it accepted the request `toId` had sent first; null for „Teď ne“.
   */
  | {
      type: 'friend-invite-joined';
      fromId: string;
      toId: string;
      friendship: 'requested' | 'friends' | null;
    };

/** What a group's admins and applicants hear about requests to join it (#86). */
export type GroupRequestNotification = Extract<
  Notification,
  { type: 'group-join-request' } | { type: 'group-request-decided' }
>;

/** What the e-mails about a request to join a group need to know of the group. */
export type NotifiedGroup = {
  id: string;
  name: string;
  /** New members paused (#606): a removed member can't come back for now (QA-A081). */
  recruitingPaused?: boolean;
};

/** An admin removed or blocked a member (#63): in the centre and by e-mail, no switch turns it off. */
export type GroupMemberRemovedNotification = Extract<
  Notification,
  { type: 'group-member-removed' }
>;

/** Someone joined through the invite link (#352): to the admins, in the centre only. */
export type GroupInviteJoinedNotification = Extract<
  Notification,
  { type: 'group-invite-joined' }
>;

/** Ratings (PO 26. 11.): in the centre only, no e-mail. */
export type RatingNotification = Extract<
  Notification,
  { type: 'event-rated' } | { type: 'participant-rated' }
>;

/** What friends hear about each other (#307, #86), and the inviter of a new user (#406). */
export type FriendNotification = Extract<
  Notification,
  | { type: 'friend-request' }
  | { type: 'friend-accepted' }
  | { type: 'friend-invite-joined' }
>;

/**
 * The notifications about something that happened to an event: not the
 * group announcement nor the organizer's message, which carry their author's
 * own words and are prepared on their own.
 */
export type EventNotification = Exclude<
  Notification,
  | { type: 'group-announcement' }
  | { type: 'event-message' }
  | { type: 'group-deactivated' }
  | GroupMemberRemovedNotification
  | GroupInviteJoinedNotification
  | GroupRequestNotification
  | FriendNotification
  | RatingNotification
>;

export type NotificationType = Notification['type'];
