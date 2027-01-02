import { EmailService } from '@/core/email/interfaces/email-service.interface';
import { renderEmail } from '@/core/email/render';
import { EventNotificationEmail } from '@/core/email/templates/event-notification';
import { BackgroundWork } from '@/core/shutdown/background-work';
import {
  emailAllowed,
  emailGroupOf,
  emailSettingsUrl,
} from '@/modules/notification/domain/email-preferences';
import {
  composeAnnouncementInApp,
  composeEventInApp,
  composeEventMessageInApp,
  composeFriendInApp,
  composeGroupDeactivatedInApp,
  composeGroupInviteJoinedInApp,
  composeGroupMemberRemovedInApp,
  composeGroupRequestInApp,
  composeRatingInApp,
  composeSaverInApp,
  InAppMessage,
} from '@/modules/notification/domain/in-app';
import {
  composeAnnouncement,
  ComposedMessage,
  composeEventMessage,
  composeFriendMessage,
  composeGroupDeactivatedMessage,
  composeGroupMemberRemovedMessage,
  composeGroupRequestMessage,
  composeMessage,
} from '@/modules/notification/domain/messages';
import {
  EventNotification,
  FriendNotification,
  GroupInviteJoinedNotification,
  GroupMemberRemovedNotification,
  GroupRequestNotification,
  Notification,
  NotifiedEvent,
  RatingNotification,
  Recipient,
} from '@/modules/notification/domain/notification';
import { isPlaceToAnnounce } from '@/modules/notification/domain/place-freed';
import {
  BROKEN_BY,
  DECISIONS_ON,
  REPEAT_WINDOW_MS,
  repeatKeyOf,
} from '@/modules/notification/domain/repeat';
import {
  sendPersonal,
  unsubscribeSlotOf,
} from '@/modules/notification/domain/unsubscribe';
import { NotificationRepository } from '@/modules/notification/repositories/notification.repository';
import { PersonNameService } from '@/modules/person/services/person-name.service';
import { Config } from '@/shared/config/config.service';
import { Inject, Injectable, Logger } from '@nestjs/common';

/**
 * Who gets the notification, and who it is about; `waitlistClaim` is when
 * `claimWaitlist` marked the recipients of a freed place (review #550).
 */
type Audience = {
  recipients: Recipient[];
  person: { name: string } | null;
  waitlistClaim?: Date;
  /** Those of `recipients` who only wait for a place: a change tells them so. */
  waitingIds?: string[];
  /** Told in the centre only, no e-mail, in their own words: who saved the event and isn't going (#80). */
  savers?: string[];
};

/**
 * The e-mail and who it goes to, and the upozornění in the centre (#86) and
 * who gets that: the same people, except where the e-mail goes to its author too.
 */
type Prepared = InAppOnly & {
  recipients: Recipient[];
  message: ComposedMessage;
  /**
   * Other words for some of `recipients`: the organizer, when someone else changed or cancelled
   * their event (QA-A177), and who waits for a place on a changed one.
   */
  copies?: { userIds: string[]; message: ComposedMessage }[];
};

/** An upozornění that goes only to the centre, without an e-mail (a rating, #432). */
type InAppOnly = {
  inApp: InAppMessage;
  inAppRecipientIds: string[];
  waitlistClaim?: Date;
  /** Who saved the event, told in the centre in their own words (#80, Figma C-07). */
  saversInApp?: { inApp: InAppMessage; recipientIds: string[] };
};

/** What a log line names: ids only, never an address. */
const aboutOf = (notification: Notification): string => {
  switch (notification.type) {
    case 'group-announcement':
      return `oznámení ${notification.announcementId}`;
    case 'event-message':
      return `akce ${notification.eventId}, zpráva ${notification.messageId}`;
    case 'group-join-request':
      return `skupina ${notification.groupId}, žadatel ${notification.applicantId}`;
    case 'group-request-decided':
      return `skupina ${notification.groupId}, žadatel ${notification.userId}`;
    case 'group-member-removed':
    case 'group-invite-joined':
      return `skupina ${notification.groupId}, člen ${notification.userId}`;
    case 'group-deactivated':
      return `skupina ${notification.groupId}`;
    case 'friend-request':
    case 'friend-accepted':
    case 'friend-invite-joined':
      return `uživatel ${notification.fromId} → ${notification.toId}`;
    default:
      return `akce ${notification.eventId}`;
  }
};

/** Provider messages, arbitrary names and unknown codes can contain addresses or credentials. */
const loggedCodes = new Set([
  'EAUTH',
  'ECONNECTION',
  'ECONNRESET',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'EDNS',
  'ESOCKET',
  'ETLS',
  'EPROTOCOL',
  'EENVELOPE',
  'EMESSAGE',
  'ESTREAM',
  'EPIPE',
]);
const describeError = (error: unknown): string => {
  if (!(error instanceof Error)) return 'unknown error';
  const name =
    error instanceof TypeError
      ? 'TypeError'
      : error instanceof RangeError
        ? 'RangeError'
        : 'Error';
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' && loggedCodes.has(code)
    ? `${name} ${code}`
    : name;
};

/**
 * E-mails about events (#177, B-040, B-041) and the upozornění in the centre
 * (#86) from the same events. The one thing a service needs: `notify(...)`
 * after the change is written. It returns at once and never throws; the
 * upozornění are written and the mails go out afterwards, and what can't be
 * written or sent is logged and skipped, so it never breaks what the user did
 * or what the others get.
 */
@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(
    private readonly repository: NotificationRepository,
    @Inject('EmailService') private readonly email: EmailService,
    private readonly config: Config,
    private readonly personNames: PersonNameService,
    private readonly background: BackgroundWork,
  ) {}

  /**
   * #346: how the e-mail and the upozornění name the person they are about: the full name when
   * every recipient is close to them (an organizer of their application, an admin of their
   * request, a friend), else the nickname. Null when the person is gone.
   */
  private async personNameFor(
    recipientIds: string[],
    personId: string,
  ): Promise<string | null> {
    const person = await this.repository.findPersonNames(personId);
    if (!person) return null;
    if (recipientIds.length === 0) return person.nickname;
    // one lookup for all the recipients, however many (review #601)
    const close = await this.personNames.viewersClose(recipientIds, personId);
    return recipientIds.every((id) => close.has(id))
      ? person.name
      : person.nickname;
  }

  /**
   * Schedules delivery without waiting for mail or delaying the domain operation.
   * In this process, after the commit: a deploy waits for it, a crash between
   * the two loses it, a known limit. Why, and where a new upozornění belongs:
   * docs/adr/0003-dorucovani-upozorneni.md.
   */
  notify(notification: Notification): void {
    this.background.run(() => this.deliver(notification));
  }

  /**
   * Looks up who gets the notification, writes their upozornění in the
   * centre and sends each of them the e-mail. Never rejects. Public so a
   * test (or a job) can wait for the result.
   */
  async deliver(notification: Notification): Promise<void> {
    let prepared: Prepared | null = null;
    try {
      if (await this.isRepeat(notification)) return;
      if (notification.type === 'group-invite-joined') {
        const inAppOnly = await this.prepareGroupInviteJoined(notification);
        if (inAppOnly) await this.store(notification, inAppOnly);
        return;
      }
      if (
        notification.type === 'event-rated' ||
        notification.type === 'participant-rated'
      ) {
        const inAppOnly = await this.prepareRating(notification);
        if (inAppOnly) await this.store(notification, inAppOnly);
        return;
      }
      prepared =
        notification.type === 'group-announcement'
          ? await this.prepareAnnouncement(notification.announcementId)
          : notification.type === 'event-message'
            ? await this.prepareEventMessage(notification.messageId)
            : notification.type === 'friend-request' ||
                notification.type === 'friend-accepted' ||
                notification.type === 'friend-invite-joined'
              ? await this.prepareFriendNotification(notification)
              : notification.type === 'group-join-request' ||
                  notification.type === 'group-request-decided'
                ? await this.prepareGroupRequest(notification)
                : notification.type === 'group-member-removed'
                  ? await this.prepareGroupMemberRemoved(notification)
                  : notification.type === 'group-deactivated'
                    ? await this.prepareGroupDeactivated(
                        notification.groupId,
                        notification.byUserId,
                      )
                    : await this.prepareEventNotification(notification);
      if (!prepared) return;
      // the centre first: it doesn't wait for the mail provider
      await this.store(notification, prepared);
      // the e-mail settings (PO-13); the centre above gets everybody
      const recipients = prepared.recipients.filter((recipient) =>
        emailAllowed(notification.type, recipient),
      );
      if (recipients.length === 0) return;

      const { message, copies = [] } = prepared;
      const settingsUrl = this.settingsUrlFor(notification.type);
      const unsubscribeUrl = unsubscribeSlotOf(notification.type);
      const rendered = async ({
        subject,
        email,
      }: ComposedMessage): Promise<{ subject: string; html: string }> => ({
        subject,
        html: await renderEmail(EventNotificationEmail, {
          ...email,
          settingsUrl,
          unsubscribeUrl,
        }),
      });
      const shared = await rendered(message);
      const own = new Map<string, typeof shared>();
      for (const copy of copies) {
        const mail = await rendered(copy.message);
        for (const userId of copy.userIds) own.set(userId, mail);
      }
      // one by one: the mail provider's rate limit counts, and nobody waits
      for (const recipient of recipients) {
        const { subject, html } = own.get(recipient.id) ?? shared;
        const sent = await this.send(notification, recipient, subject, html);
        // a freed place: claim → deliver → keep, or give the claim back (review #550)
        if (!sent && prepared.waitlistClaim) {
          await this.releaseWaitlistClaim(
            notification,
            prepared.waitlistClaim,
            [recipient.id],
          );
        }
      }
    } catch (error) {
      this.logger.error(
        `Upozornění ${notification.type} (${aboutOf(notification)}) se nepodařilo připravit: ${describeError(error)}`,
      );
      // nothing was sent yet (each e-mail catches its own failure): give it all back
      if (prepared?.waitlistClaim) {
        await this.releaseWaitlistClaim(notification, prepared.waitlistClaim);
      }
    }
  }

  /**
   * Who waited on a cancelled event (review #550); the participants hear of
   * the cancellation even when the waitlist can't be read, so never throws.
   */
  private async cancelledWaitlist(eventId: string): Promise<Recipient[]> {
    try {
      return (await this.repository.takeCancelledWaitlist(eventId)) ?? [];
    } catch (error) {
      this.logger.warn(
        `Zrušení akce ${eventId}: čekací listinu se nepodařilo přečíst: ${describeError(error)}`,
      );
      return [];
    }
  }

  /**
   * The active members of a deactivated group, who get its e-mail instead
   * of one per cancelled event (#463). The waitlist is already taken by now,
   * so like `cancelledWaitlist` this never throws: when the members can't be
   * read, everybody gets the cancel by e-mail too, as before.
   */
  private async deactivatedGroupMembers(
    groupId: string,
    eventId: string,
  ): Promise<Set<string>> {
    try {
      const members = await this.repository.findActiveMembers(groupId);
      return new Set(members.map(({ id }) => id));
    } catch (error) {
      this.logger.warn(
        `Zrušení akce ${eventId}: členy skupiny ${groupId} se nepodařilo přečíst, e-mail dostanou všichni: ${describeError(error)}`,
      );
      return new Set();
    }
  }

  /**
   * Gives back the claim of a freed place that didn't reach the user (review
   * #550), so the next freed place tells them; there is no retry job, the
   * next freed place is the retry. Never throws.
   */
  private async releaseWaitlistClaim(
    notification: Notification,
    claimedAt: Date,
    userIds?: string[],
  ): Promise<void> {
    if (notification.type !== 'place-freed') return;
    try {
      await this.repository.releaseWaitlistClaim(
        notification.eventId,
        claimedAt,
        userIds,
      );
    } catch (error) {
      this.logger.warn(
        `Uvolněné místo (${aboutOf(notification)}): nároky se nepodařilo vrátit: ${describeError(error)}`,
      );
    }
  }

  /**
   * For a job that keeps its own send log (#465, review #506): like
   * `deliver`, but it throws when the upozornění or an e-mail can't be
   * written or sent, so the job can release its claim and retry; the e-mail
   * goes last, so a return means the provider accepted it. `inApp: false`
   * skips an upozornění an earlier attempt already wrote. False when there
   * is nobody to tell (the event is gone, the recipient blocked or deleted).
   */
  async deliverOrThrow(
    notification: EventNotification,
    { inApp }: { inApp: boolean },
  ): Promise<boolean> {
    const prepared = await this.prepareEventNotification(notification);
    if (!prepared) return false;
    if (inApp) {
      await this.repository.createInApp(
        prepared.inAppRecipientIds,
        prepared.inApp,
      );
      // no caller with a change or a cancellation yet; kept so the two paths write the same
      if (prepared.saversInApp) {
        await this.repository.createInApp(
          prepared.saversInApp.recipientIds,
          prepared.saversInApp.inApp,
        );
      }
    }
    const { message } = prepared;
    // the e-mail settings (PO-13) count here too; the upozornění stays
    const recipients = prepared.recipients.filter((recipient) =>
      emailAllowed(notification.type, recipient),
    );
    if (recipients.length === 0) return true;
    const html = await renderEmail(EventNotificationEmail, {
      ...message.email,
      settingsUrl: this.settingsUrlFor(notification.type),
      unsubscribeUrl: unsubscribeSlotOf(notification.type),
    });
    for (const recipient of recipients) {
      await sendPersonal(
        this.email,
        { to: recipient.email, subject: message.subject, html: html },
        { type: notification.type, userId: recipient.id },
        this.config,
      );
    }
    return true;
  }

  /**
   * „Nastavení e-mailů“ in the footer only where a switch there stops this e-mail; a freed place,
   * a removal or the end of a group always go, and the link would promise otherwise (QA-A159).
   */
  private settingsUrlFor(type: string): string | undefined {
    return emailGroupOf(type) === null
      ? undefined
      : emailSettingsUrl(this.config.frontendUrl);
  }

  /** Null when the event is gone or there is nobody to tell. */
  private async prepareEventNotification(
    notification: EventNotification,
  ): Promise<Prepared | null> {
    const event = await this.repository.findEvent(notification.eventId);
    if (!event) return null;
    const {
      recipients,
      person,
      waitlistClaim,
      waitingIds = [],
      savers = [],
    } = await this.audienceOf(notification, event);
    if (recipients.length === 0 && savers.length === 0) return null;
    // a sign-up to an open event is e-mailed only to an organizer who asked for it (#86)
    let emailed =
      notification.type === 'participant-joined' && !event.emailOnJoin
        ? []
        : recipients;
    // cancelled with its group: its members have the group's e-mail, one is enough (B-051, #463)
    if (
      notification.type === 'event-cancelled' &&
      notification.deactivatedGroupId
    ) {
      const members = await this.deactivatedGroupMembers(
        notification.deactivatedGroupId,
        event.id,
      );
      emailed = emailed.filter(({ id }) => !members.has(id));
    }
    try {
      const context = { event, person, frontendUrl: this.config.frontendUrl };
      const byUserId =
        notification.type === 'event-changed' ||
        notification.type === 'event-cancelled'
          ? notification.byUserId
          : undefined;
      return {
        recipients: emailed,
        message: composeMessage(notification, context),
        copies: [
          ...(waitingIds.length > 0
            ? [
                {
                  userIds: waitingIds,
                  message: composeMessage(notification, {
                    ...context,
                    isForWaiting: true,
                  }),
                },
              ]
            : []),
          ...(byUserId && byUserId !== event.organizerId
            ? [
                {
                  userIds: [event.organizerId],
                  message: composeMessage(notification, {
                    ...context,
                    isForOrganizer: true,
                  }),
                },
              ]
            : []),
        ],
        inApp: composeEventInApp(notification, event, person),
        inAppRecipientIds: recipients.map(({ id }) => id),
        waitlistClaim,
        ...((notification.type === 'event-changed' ||
          notification.type === 'event-cancelled') &&
        savers.length > 0
          ? {
              saversInApp: {
                inApp: composeSaverInApp(notification, event),
                recipientIds: savers,
              },
            }
          : {}),
      };
    } catch (error) {
      // claimed but nothing to deliver: `deliver` never sees the claim, give it back here (review #550)
      if (waitlistClaim) {
        await this.releaseWaitlistClaim(notification, waitlistClaim);
      }
      throw error;
    }
  }

  /**
   * A group announcement (#194) goes to every active member of the group,
   * admins and its author included: Figma D-08 promises it to all of them,
   * and the author's copy shows what the members got. The upozornění in the
   * centre doesn't go to the author: it is news only to the others. Null
   * when it is gone.
   */
  private async prepareAnnouncement(
    announcementId: string,
  ): Promise<Prepared | null> {
    const announcement = await this.repository.findAnnouncement(announcementId);
    if (!announcement) return null;
    const recipients = await this.repository.findActiveMembers(
      announcement.group.id,
    );
    return {
      recipients,
      message: composeAnnouncement(announcement, this.config.frontendUrl),
      inApp: composeAnnouncementInApp(announcement),
      inAppRecipientIds: recipients
        .map(({ id }) => id)
        .filter((id) => id !== announcement.senderId),
    };
  }

  /**
   * The organizer's message (#176) goes to every approved participant of
   * the event, not to the organizer who wrote it, and not to anyone waiting,
   * rejected or removed. Null when it is gone.
   */
  private async prepareEventMessage(
    messageId: string,
  ): Promise<Prepared | null> {
    const message = await this.repository.findEventMessage(messageId);
    if (!message) return null;
    const recipients = await this.repository.findApprovedParticipants(
      message.event.id,
      message.senderId,
    );
    return {
      recipients,
      message: composeEventMessage(message, this.config.frontendUrl),
      inApp: composeEventMessageInApp(message),
      inAppRecipientIds: recipients.map(({ id }) => id),
    };
  }

  /**
   * A request to join a group (#86): every active admin hears of it (the
   * applicant is never one), the applicant of the decision. Null when the
   * group is gone or there is nobody to tell.
   */
  private async prepareGroupRequest(
    notification: GroupRequestNotification,
  ): Promise<Prepared | null> {
    const group = await this.repository.findGroup(notification.groupId);
    if (!group) return null;
    let recipients: Recipient[];
    let person: { name: string } | null = null;
    if (notification.type === 'group-join-request') {
      const admins = await this.repository.findGroupAdmins(group.id);
      recipients = admins.filter(({ id }) => id !== notification.applicantId);
      const name = await this.personNameFor(
        recipients.map(({ id }) => id),
        notification.applicantId,
      );
      person = name ? { name } : null;
    } else {
      recipients = await this.repository.findRecipients([notification.userId]);
    }
    if (recipients.length === 0) return null;
    return {
      recipients,
      message: composeGroupRequestMessage(
        notification,
        group,
        person,
        this.config.frontendUrl,
      ),
      inApp: composeGroupRequestInApp(notification, group, person),
      inAppRecipientIds: recipients.map(({ id }) => id),
    };
  }

  /** The group's admins (#352), in the centre only: who joined through the invite link. */
  private async prepareGroupInviteJoined(
    notification: GroupInviteJoinedNotification,
  ): Promise<InAppOnly | null> {
    const group = await this.repository.findGroup(notification.groupId);
    if (!group) return null;
    const admins = (await this.repository.findGroupAdmins(group.id)).filter(
      ({ id }) => id !== notification.userId,
    );
    if (admins.length === 0) return null;
    const recipientIds = admins.map(({ id }) => id);
    const name = await this.personNameFor(recipientIds, notification.userId);
    return {
      inApp: composeGroupInviteJoinedInApp(
        notification,
        group,
        name ? { name } : null,
      ),
      inAppRecipientIds: recipientIds,
    };
  }

  /**
   * The group is no longer active (#463, B-051): every active member hears
   * it, admins included, except `byUserId` who did it. Null when the group
   * is gone or there is nobody else to tell.
   */
  private async prepareGroupDeactivated(
    groupId: string,
    byUserId: string,
  ): Promise<Prepared | null> {
    const group = await this.repository.findGroup(groupId);
    if (!group) return null;
    const recipients = (
      await this.repository.findActiveMembers(group.id)
    ).filter(({ id }) => id !== byUserId);
    if (recipients.length === 0) return null;
    return {
      recipients,
      message: composeGroupDeactivatedMessage(group, this.config.frontendUrl),
      inApp: composeGroupDeactivatedInApp(group),
      inAppRecipientIds: recipients.map(({ id }) => id),
    };
  }

  /**
   * Friends (#307, #86): the one asked hears of a request, the one who asked
   * of the acceptance; the e-mail names the other person. Null when either
   * of them can't be written to or named (blocked, deleted, gone).
   */
  private async prepareFriendNotification(
    notification: FriendNotification,
  ): Promise<Prepared | null> {
    const [recipients, name] = await Promise.all([
      this.repository.findRecipients([notification.toId]),
      this.personNameFor([notification.toId], notification.fromId),
    ]);
    if (recipients.length === 0 || name === null) return null;
    const person = { id: notification.fromId, name };
    return {
      recipients,
      message: composeFriendMessage(
        notification,
        person,
        this.config.frontendUrl,
      ),
      inApp: composeFriendInApp(notification, person),
      inAppRecipientIds: recipients.map(({ id }) => id),
    };
  }

  /**
   * A new rating (PO 26. 11.): the organizer of the rated event, or the rated participants,
   * hear of it in the centre; no e-mail. Null when the event is gone or nobody can be told.
   */
  private async prepareRating(
    notification: RatingNotification,
  ): Promise<InAppOnly | null> {
    const event = await this.repository.findEvent(notification.eventId);
    if (!event) return null;
    const recipients = await this.repository.findRecipients(
      notification.type === 'event-rated'
        ? [event.organizerId]
        : notification.participantIds,
    );
    if (recipients.length === 0) return null;
    return {
      inApp: composeRatingInApp(notification, event),
      inAppRecipientIds: recipients.map(({ id }) => id),
    };
  }

  /**
   * The removed or blocked user (#63), in the centre and by e-mail; no switch turns the e-mail
   * off (decided 4. 12., as the group's end, #463).
   */
  private async prepareGroupMemberRemoved(
    notification: GroupMemberRemovedNotification,
  ): Promise<Prepared | null> {
    const group = await this.repository.findGroup(notification.groupId);
    if (!group) return null;
    const recipients = await this.repository.findRecipients([
      notification.userId,
    ]);
    if (recipients.length === 0) return null;
    return {
      recipients,
      message: composeGroupMemberRemovedMessage(
        notification,
        group,
        this.config.frontendUrl,
      ),
      inApp: composeGroupMemberRemovedInApp(notification, group),
      inAppRecipientIds: recipients.map(({ id }) => id),
    };
  }

  /**
   * The same person joined, asked or left the same event in the last 24 hours and the organizer
   * was told (QA-A022): no second upozornění or e-mail. Their list shows the current state. A
   * request asked again after a decision is told (QA-A207).
   */
  private async isRepeat(notification: Notification): Promise<boolean> {
    const key = repeatKeyOf(notification);
    if (!key) return false;
    const since = new Date(Date.now() - REPEAT_WINDOW_MS);
    const decisions = DECISIONS_ON[key.type];
    const breakers = BROKEN_BY[key.type];
    const isRepeat =
      decisions || breakers
        ? await this.repository.hasUndecidedInAppSince(
            key,
            since,
            decisions ?? [],
            breakers ?? [],
          )
        : await this.repository.hasInAppSince(key, since);
    // a request still waiting: the bell lights again, without a second e-mail (review #694)
    if (isRepeat && decisions) await this.repository.reopenInApp(key, since);
    return isRepeat;
  }

  /** Writes the upozornění in the centre (#86); a failure is logged, the e-mails still go. */
  private async store(
    notification: Notification,
    { inApp, inAppRecipientIds, saversInApp }: InAppOnly,
  ): Promise<void> {
    // each batch on its own: the participants' failing leaves who saved it told, and back
    const batches = [
      { userIds: inAppRecipientIds, message: inApp },
      ...(saversInApp
        ? [{ userIds: saversInApp.recipientIds, message: saversInApp.inApp }]
        : []),
    ];
    for (const { userIds, message } of batches) {
      try {
        await this.repository.createInApp(userIds, message);
      } catch (error) {
        this.logger.error(
          `Upozornění ${notification.type} (${aboutOf(notification)}) se nepodařilo uložit do centra: ${describeError(error)}`,
        );
      }
    }
  }

  private async send(
    notification: Notification,
    recipient: Recipient,
    subject: string,
    html: string,
  ): Promise<boolean> {
    try {
      // the recipient's own „Odhlásit tyhle e-maily“ and List-Unsubscribe (QA-A059)
      await sendPersonal(
        this.email,
        { to: recipient.email, subject: subject, html: html },
        { type: notification.type, userId: recipient.id },
        this.config,
      );
      return true;
    } catch (error) {
      this.logger.warn(
        `E-mail ${notification.type} (${aboutOf(notification)}) pro uživatele ${recipient.id} se nepodařilo odeslat: ${describeError(error)}`,
      );
      return false;
    }
  }

  /**
   * Who hears of a change or a cancellation: everyone with a place or a
   * request but its author, and the organizer when someone else made it — a
   * group's admin or the superadmin (QA-A177). Without an author (account
   * deletion), the organizer is the author.
   */
  private async changeAudience(
    event: NotifiedEvent,
    byUserId: string | undefined,
  ): Promise<Recipient[]> {
    const author = byUserId ?? event.organizerId;
    const [audience, organizer] = await Promise.all([
      this.repository.findAudience(event.id, author),
      author === event.organizerId
        ? Promise.resolve([])
        : this.repository.findRecipients([event.organizerId]),
    ]);
    return withoutRepeats(organizer, audience);
  }

  /**
   * Who each kind goes to (B-041): the participants hear of the decision on
   * their request, of a change and of a cancellation; whoever runs the event
   * (its organizer, a group's admins) of a new request and of somebody leaving. Nobody gets a mail about what they did
   * themselves.
   */
  private async audienceOf(
    notification: EventNotification,
    event: NotifiedEvent,
  ): Promise<Audience> {
    switch (notification.type) {
      case 'request-decided':
        return {
          recipients: await this.repository.findRecipients(
            notification.userIds,
          ),
          person: null,
        };
      case 'participant-removed':
        return {
          recipients: await this.repository.findRecipients([
            notification.participantId,
          ]),
          person: null,
        };
      case 'place-assigned':
        return {
          recipients: await this.repository.findRecipients([
            notification.participantId,
          ]),
          person: null,
        };
      case 'event-hidden':
        return {
          recipients: await this.repository.findRecipients([event.organizerId]),
          person: null,
        };
      // PO-08 (#547): only while the place is still free – someone may have taken it
      // meanwhile – and once per free place to each: told again only after the
      // event was full in between (review #550). The count read above is just a
      // shortcut; `claimWaitlist` recounts under a lock and claims only a real place.
      case 'place-freed': {
        const now = new Date();
        if (!isPlaceToAnnounce(event, now)) {
          return { recipients: [], person: null };
        }
        return {
          recipients: await this.repository.claimWaitlist(event.id, now),
          person: null,
          waitlistClaim: now,
        };
      }
      // „dáme ti vědět“ holds for a cancellation too: the waitlist hears of it
      // and is cleared, nothing to wait for any more (PO-08, review #550)
      case 'event-cancelled': {
        const [audience, waiting, savers] = await Promise.all([
          this.changeAudience(event, notification.byUserId),
          this.cancelledWaitlist(event.id),
          this.repository.findSaverIds(
            event.id,
            notification.byUserId ?? event.organizerId,
          ),
        ]);
        const recipients = withoutRepeats(audience, waiting);
        return {
          recipients,
          person: null,
          savers: notToldYet(savers, recipients),
        };
      }
      // who waits may get the place by itself, so they hear of a new time as the participants do;
      // #80: who saved it hears of it too, in the centre
      case 'event-changed': {
        const author = notification.byUserId ?? event.organizerId;
        const [audience, waiting, savers] = await Promise.all([
          this.changeAudience(event, notification.byUserId),
          this.repository.findWaitlist(event.id, author),
          this.repository.findSaverIds(event.id, author),
        ]);
        const recipients = withoutRepeats(audience, waiting);
        return {
          recipients,
          person: null,
          waitingIds: notToldYet(
            waiting.map(({ id }) => id),
            audience,
          ),
          savers: notToldYet(savers, recipients),
        };
      }
      case 'event-hidden-participants':
        return {
          recipients: await this.repository.findAudience(
            event.id,
            event.organizerId,
          ),
          person: null,
        };
      // a sign-up to an open event: the organizer's own choice of e-mail (#86), so theirs only
      case 'participant-joined': {
        const personId = notification.participantId;
        if (personId === event.organizerId) {
          return { recipients: [], person: null };
        }
        const [recipients, name] = await Promise.all([
          this.repository.findRecipients([event.organizerId]),
          this.personNameFor([event.organizerId], personId),
        ]);
        return { recipients, person: name ? { name } : null };
      }
      // who went last time hears of the next one, from who organizes it (QA-A062)
      case 'event-repeated': {
        const recipients = await this.repository.findPastParticipants(
          notification.fromEventId,
          event.id,
        );
        if (recipients.length === 0) return { recipients, person: null };
        const name = await this.personNameFor(
          recipients.map(({ id }) => id),
          event.organizerId,
        );
        return { recipients, person: name ? { name } : null };
      }
      // whoever can decide the request or fill the place, the group's admins too (QA-A330)
      case 'request-received':
      case 'participant-left': {
        const personId =
          notification.type === 'request-received'
            ? notification.applicantId
            : notification.participantId;
        const recipients = (
          await this.repository.findEventManagers(event.id)
        ).filter(({ id }) => id !== personId);
        if (recipients.length === 0) return { recipients, person: null };
        const name = await this.personNameFor(
          recipients.map(({ id }) => id),
          personId,
        );
        return { recipients, person: name ? { name } : null };
      }
    }
  }
}

/** Both lists, each person once, in the order given. */
const withoutRepeats = (
  first: Recipient[],
  second: Recipient[],
): Recipient[] => {
  const known = new Set(first.map(({ id }) => id));
  return [...first, ...second.filter(({ id }) => !known.has(id))];
};

/** Who saved it and isn't among the recipients already (a participant who saved it too). */
const notToldYet = (savers: string[], recipients: Recipient[]): string[] => {
  const told = new Set(recipients.map(({ id }) => id));
  return savers.filter((id) => !told.has(id));
};
