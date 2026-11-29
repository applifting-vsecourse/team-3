import { PrismaService } from '@/core/prisma/prisma.service';
import { InAppMessage } from '@/modules/notification/domain/in-app';
import {
  NotifiedAnnouncement,
  NotifiedEvent,
  NotifiedEventMessage,
  NotifiedGroup,
  Recipient,
} from '@/modules/notification/domain/notification';
import { Injectable } from '@nestjs/common';

// Nobody blocked (B-063) or deleted (B-080) is written to.
const deliverable = { blockedAt: null, deletedAt: null } as const;
const recipientSelect = { id: true, name: true, email: true } as const;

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
        organizerUserId: true,
        emailOnJoin: true,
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

  /** The name of somebody the e-mail is about, whoever they are now. */
  async findPersonName(userId: string): Promise<string | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { name: true },
    });
    return user?.name ?? null;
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
   * Everyone waiting for a place on the event who wasn't told of one since
   * `cutoff` (PO-08, #547, review #550), the earliest first; only while it is
   * published – a cancelled or deactivated one has no place to take. Marks
   * them told at `now` with one conditional update first, so places freed one
   * by one, even at the same moment, tell each of them once per cooldown.
   */
  async claimWaitlist(
    eventId: string,
    now: Date,
    cutoff: Date,
  ): Promise<Recipient[]> {
    await this.prisma.eventWaitlist.updateMany({
      where: {
        eventId,
        event: { status: 'published' },
        user: deliverable,
        OR: [{ notifiedAt: null }, { notifiedAt: { lt: cutoff } }],
      },
      data: { notifiedAt: now },
    });
    const entries = await this.prisma.eventWaitlist.findMany({
      where: { eventId, notifiedAt: now, user: deliverable },
      select: { user: { select: recipientSelect } },
      orderBy: [{ createdAt: 'asc' }, { userId: 'asc' }],
    });
    return entries.map((entry) => entry.user);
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
      select: { id: true, name: true },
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

  /** One upozornění in the centre (#86) for each of these users, all at once. */
  async createInApp(userIds: string[], message: InAppMessage): Promise<void> {
    if (userIds.length === 0) return;
    await this.prisma.notification.createMany({
      data: userIds.map((userId) => ({ userId, ...message })),
    });
  }
}
