import { PrismaService } from '@/core/prisma/prisma.service';
import { waitlistToldBefore } from '@/modules/event/domain/waitlist';
import { InAppMessage } from '@/modules/notification/domain/in-app';
import {
  NotifiedAnnouncement,
  NotifiedEvent,
  NotifiedEventMessage,
  NotifiedGroup,
  Recipient,
} from '@/modules/notification/domain/notification';
import { hasFreePlace } from '@/modules/notification/domain/place-freed';
import { Injectable } from '@nestjs/common';

// Nobody blocked (B-063) or deleted (B-080) is written to.
const deliverable = { blockedAt: null, deletedAt: null } as const;
// with the e-mail settings (PO-13), which NotificationService checks before each e-mail
const recipientSelect = {
  id: true,
  name: true,
  email: true,
  emailReminders: true,
  emailEventUpdates: true,
  emailRequests: true,
  emailMessages: true,
} as const;

@Injectable()
export class NotificationRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** What the e-mails say of the event; null when it is gone. */
  async findEvent(eventId: string): Promise<NotifiedEvent | null> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: {
        id: true,
        title: true,
        startsAt: true,
        endsAt: true,
        address: true,
        cancelReason: true,
        maxParticipants: true,
        offAppCount: true,
        organizerUserId: true,
        emailOnJoin: true,
        approvalMode: true,
        _count: {
          select: { participations: { where: { status: 'approved' } } },
        },
      },
    });
    if (!event) return null;
    const { _count, organizerUserId, ...rest } = event;
    return {
      ...rest,
      approvedCount: _count.participations,
      organizerId: organizerUserId,
    };
  }

  /**
   * The names of somebody the e-mail is about, whoever they are now (#346: the service picks the
   * full name or the nickname by who reads it).
   */
  async findPersonNames(
    userId: string,
  ): Promise<{ name: string; nickname: string } | null> {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, nickname: true },
    });
  }

  /** These users, except those who can't be written to. */
  async findRecipients(userIds: string[]): Promise<Recipient[]> {
    if (userIds.length === 0) return [];
    return this.prisma.user.findMany({
      where: { id: { in: userIds }, ...deliverable },
      select: recipientSelect,
      orderBy: { id: 'asc' },
    });
  }

  /**
   * Who runs the event (canManageEvent): its organizer and, for a group's
   * event, the group's active admins. They decide its requests, so they hear
   * of them (QA-A330, as group-join-request goes to every admin).
   */
  async findEventManagers(eventId: string): Promise<Recipient[]> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: { organizerUserId: true, groupId: true },
    });
    if (!event) return [];
    return this.prisma.user.findMany({
      where: {
        ...deliverable,
        OR: [
          { id: event.organizerUserId },
          ...(event.groupId
            ? [
                {
                  groupMemberships: {
                    some: {
                      groupId: event.groupId,
                      role: 'admin' as const,
                      status: 'active' as const,
                    },
                  },
                },
              ]
            : []),
        ],
      },
      select: recipientSelect,
      orderBy: { id: 'asc' },
    });
  }

  /**
   * Everyone with a place or a waiting request in the event (B-041), except
   * `exceptUserId`: the organizer who cancels or changes the event doesn't
   * need an e-mail about it, even when they signed up for their own event.
   */
  async findAudience(
    eventId: string,
    exceptUserId: string,
  ): Promise<Recipient[]> {
    const participations = await this.prisma.participation.findMany({
      where: {
        eventId,
        status: { in: ['approved', 'pending'] },
        userId: { not: exceptUserId },
        user: deliverable,
      },
      select: { user: { select: recipientSelect } },
      orderBy: { id: 'asc' },
    });
    return participations.map((participation) => participation.user);
  }

  /**
   * Who waits for a place on the event, the earliest first, except `exceptUserId` who changed it:
   * the place can come to them by itself, so they must know when and where it is.
   */
  async findWaitlist(
    eventId: string,
    exceptUserId: string,
  ): Promise<Recipient[]> {
    const entries = await this.prisma.eventWaitlist.findMany({
      where: { eventId, userId: { not: exceptUserId }, user: deliverable },
      select: { user: { select: recipientSelect } },
      orderBy: [{ createdAt: 'asc' }, { userId: 'asc' }],
    });
    return entries.map((entry) => entry.user);
  }

  /**
   * Who took part in `fromEventId` and may hear of its next event `eventId` (QA-A062): an
   * approved place there, the account still reachable, not who runs the new event, nobody
   * already in it (a place, a request or the waitlist), and for a group's event never someone the
   * group blocked; a members-only event only to its active members.
   */
  async findPastParticipants(
    fromEventId: string,
    eventId: string,
  ): Promise<Recipient[]> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: { organizerUserId: true, groupId: true, visibility: true },
    });
    if (!event) return [];
    const participations = await this.prisma.participation.findMany({
      where: {
        eventId: fromEventId,
        status: 'approved',
        userId: { not: event.organizerUserId },
        user: {
          ...deliverable,
          participations: { none: { eventId } },
          waitlists: { none: { eventId } },
          ...(event.groupId
            ? {
                groupMemberships:
                  event.visibility === 'members'
                    ? { some: { groupId: event.groupId, status: 'active' } }
                    : { none: { groupId: event.groupId, status: 'blocked' } },
              }
            : {}),
        },
      },
      select: { user: { select: recipientSelect } },
      orderBy: { id: 'asc' },
    });
    return participations.map((participation) => participation.user);
  }

  /**
   * Who saved the event for later (#80, PO-07 #546), except `exceptUserId` (who changed or
   * cancelled it), while they may still see it: a members-only event only for its organizer and
   * the group's active members, nobody the group blocked, as Moje › Uložené lists it. A bookmark gets the upozornění in
   * the centre, not an e-mail.
   */
  async findSaverIds(eventId: string, exceptUserId: string): Promise<string[]> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: { visibility: true, organizerUserId: true, groupId: true },
    });
    if (!event) return [];
    const saved = await this.prisma.savedEvent.findMany({
      where: {
        eventId,
        userId: { not: exceptUserId },
        user: {
          ...deliverable,
          // a group that blocked them shows them none of its events (#63)
          ...(event.groupId
            ? {
                groupMemberships: {
                  none: { groupId: event.groupId, status: 'blocked' as const },
                },
              }
            : {}),
        },
        ...(event.visibility === 'members'
          ? {
              OR: [
                { userId: event.organizerUserId },
                ...(event.groupId
                  ? [
                      {
                        user: {
                          groupMemberships: {
                            some: {
                              groupId: event.groupId,
                              status: 'active' as const,
                            },
                          },
                        },
                      },
                    ]
                  : []),
              ],
            }
          : {}),
      },
      select: { userId: true },
      orderBy: { createdAt: 'asc' },
    });
    return saved.map(({ userId }) => userId);
  }

  /**
   * Claims everyone waiting for a place on the event who wasn't told of the
   * current free place yet (PO-08, #547, review #550), the earliest first.
   * Only when a place is really free at `claimedAt`: in one transaction the
   * event row is locked `FOR SHARE` and the places recounted (the approved and
   * the people off the app, #556), so a
   * join or an approval (they lock it `FOR UPDATE`) waits for the claim, or
   * the claim waits for it and sees the event full – then nobody is marked
   * or told. A cancelled or deactivated event has no place to take. The mark
   * `notifiedAt = claimedAt` makes places freed one by one tell each of them
   * once; it stays until the event is full again (`EventRepository`, in the
   * transaction that took the last place) or the delivery fails
   * (`releaseWaitlistClaim`).
   */
  async claimWaitlist(eventId: string, claimedAt: Date): Promise<Recipient[]> {
    return this.prisma.$transaction(async (tx) => {
      const [event] = await tx.$queryRaw<
        {
          startsAt: Date;
          maxParticipants: number | null;
          offAppCount: number;
        }[]
      >`SELECT "startsAt", "maxParticipants", "offAppCount" FROM "event"
        WHERE "id" = ${eventId} AND "status" = 'published' FOR SHARE`;
      if (!event) return [];
      const approvedCount = await tx.participation.count({
        where: { eventId, status: 'approved' },
      });
      if (!hasFreePlace({ ...event, approvedCount }, claimedAt)) return [];
      await tx.eventWaitlist.updateMany({
        where: {
          eventId,
          user: deliverable,
          // not told yet, or told so long ago it is news again (QA-A023)
          OR: [
            { notifiedAt: null },
            { notifiedAt: { lt: waitlistToldBefore(claimedAt) } },
          ],
        },
        data: { notifiedAt: claimedAt },
      });
      // a failure here rolls the marks back with the transaction
      const entries = await tx.eventWaitlist.findMany({
        where: { eventId, notifiedAt: claimedAt, user: deliverable },
        select: { user: { select: recipientSelect } },
        orderBy: [{ createdAt: 'asc' }, { userId: 'asc' }],
      });
      return entries.map((entry) => entry.user);
    });
  }

  /**
   * Gives back a claim of `claimWaitlist` that wasn't delivered (review
   * #550): only the mark of that very claim, for these users or all of it.
   */
  async releaseWaitlistClaim(
    eventId: string,
    claimedAt: Date,
    userIds?: string[],
  ): Promise<void> {
    await this.prisma.eventWaitlist.updateMany({
      where: {
        eventId,
        notifiedAt: claimedAt,
        ...(userIds ? { userId: { in: userIds } } : {}),
      },
      data: { notifiedAt: null },
    });
  }

  /**
   * Who waited for a place on a cancelled event (PO-08, review #550): they
   * hear of the cancellation like the participants, and the waitlist is
   * cleared in the same transaction – there is no place to wait for any more.
   * Nothing while the event is not cancelled.
   */
  async takeCancelledWaitlist(eventId: string): Promise<Recipient[]> {
    return this.prisma.$transaction(async (tx) => {
      const cancelled = { eventId, event: { status: 'cancelled' as const } };
      const entries = await tx.eventWaitlist.findMany({
        where: { ...cancelled, user: deliverable },
        select: { user: { select: recipientSelect } },
        orderBy: [{ createdAt: 'asc' }, { userId: 'asc' }],
      });
      await tx.eventWaitlist.deleteMany({ where: cancelled });
      return entries.map((entry) => entry.user);
    });
  }

  /** What a group announcement's e-mail says (#194); null when it is gone. */
  async findAnnouncement(id: string): Promise<NotifiedAnnouncement | null> {
    return this.prisma.groupAnnouncement.findUnique({
      where: { id },
      select: {
        id: true,
        subject: true,
        body: true,
        senderId: true,
        group: { select: { id: true, name: true } },
      },
    });
  }

  /**
   * The group's active members, admins included (#194). A pending request
   * or a block is not membership.
   */
  async findActiveMembers(groupId: string): Promise<Recipient[]> {
    const members = await this.prisma.groupMember.findMany({
      where: {
        groupId,
        status: 'active',
        user: deliverable,
      },
      select: { user: { select: recipientSelect } },
      orderBy: { id: 'asc' },
    });
    return members.map((member) => member.user);
  }

  /** What an organizer's message says, with its event (#176); null when it is gone. */
  async findEventMessage(id: string): Promise<NotifiedEventMessage | null> {
    return this.prisma.eventMessage.findUnique({
      where: { id },
      select: {
        id: true,
        subject: true,
        body: true,
        senderId: true,
        event: { select: { id: true, title: true } },
      },
    });
  }

  /**
   * The event's approved participants (#176), except `exceptUserId`: the
   * organizer who wrote the message doesn't get it back, even when they
   * signed up for their own event. Waiting, rejected, removed and withdrawn
   * places don't count.
   */
  async findApprovedParticipants(
    eventId: string,
    exceptUserId: string,
  ): Promise<Recipient[]> {
    const participations = await this.prisma.participation.findMany({
      where: {
        eventId,
        status: 'approved',
        userId: { not: exceptUserId },
        user: deliverable,
      },
      select: { user: { select: recipientSelect } },
      orderBy: { id: 'asc' },
    });
    return participations.map((participation) => participation.user);
  }

  /** What the e-mails about a request to join say of the group (#86); null when it is gone. */
  async findGroup(groupId: string): Promise<NotifiedGroup | null> {
    return this.prisma.group.findUnique({
      where: { id: groupId },
      select: { id: true, name: true, recruitingPaused: true },
    });
  }

  /** The group's active admins, who decide requests to join (#86). */
  async findGroupAdmins(groupId: string): Promise<Recipient[]> {
    const admins = await this.prisma.groupMember.findMany({
      where: { groupId, role: 'admin', status: 'active', user: deliverable },
      select: { user: { select: recipientSelect } },
      orderBy: { id: 'asc' },
    });
    return admins.map((admin) => admin.user);
  }

  /** Whether this upozornění was written since then (QA-A022): the same kind, target and person. */
  async hasInAppSince(
    key: { type: InAppMessage['type']; targetId: string; actorId: string },
    since: Date,
  ): Promise<boolean> {
    const found = await this.prisma.notification.findFirst({
      where: { ...key, createdAt: { gte: since } },
      select: { id: true },
    });
    return found !== null;
  }

  /**
   * Like hasInAppSince, but the earlier one counts only while nothing answered it afterwards: a
   * decision that reached the applicant (QA-A207), or the opposite move of the same person
   * (`breakers`: left after joined, review #694).
   */
  async hasUndecidedInAppSince(
    key: { type: InAppMessage['type']; targetId: string; actorId: string },
    since: Date,
    decisions: InAppMessage['type'][],
    breakers: InAppMessage['type'][] = [],
  ): Promise<boolean> {
    const earlier = await this.prisma.notification.findFirst({
      where: { ...key, createdAt: { gte: since } },
      select: { createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
    if (!earlier) return false;
    const answered = await this.prisma.notification.findFirst({
      where: {
        targetId: key.targetId,
        createdAt: { gt: earlier.createdAt },
        OR: [
          { userId: key.actorId, type: { in: decisions } },
          { actorId: key.actorId, type: { in: breakers } },
        ],
      },
      select: { id: true },
    });
    return answered === null;
  }

  /**
   * A request asked again while the earlier one waits (review #694): its upozornění lights the
   * bell again, as a withdrawal marked it read on the organizer's behalf. No second e-mail.
   */
  async reopenInApp(
    key: { type: InAppMessage['type']; targetId: string; actorId: string },
    since: Date,
  ): Promise<void> {
    await this.prisma.notification.updateMany({
      where: { ...key, createdAt: { gte: since } },
      data: { readAt: null },
    });
  }

  /** One upozornění in the centre (#86) for each of these users, all at once. */
  async createInApp(userIds: string[], message: InAppMessage): Promise<void> {
    if (userIds.length === 0) return;
    await this.prisma.notification.createMany({
      data: userIds.map((userId) => ({ userId, ...message })),
    });
  }
}
