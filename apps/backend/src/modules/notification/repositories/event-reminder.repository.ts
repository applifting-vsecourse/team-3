import { PrismaService } from '@/core/prisma/prisma.service';
import { Prisma } from '@/generated/prisma/client';
import {
  EventReminder,
  eventReminderKey,
  PARTICIPANT_REMINDER_HOURS,
  REMINDER_GRACE_HOURS,
  ReminderEvent,
} from '@/modules/notification/domain/event-reminder';
import { InAppMessage } from '@/modules/notification/domain/in-app';
import {
  claimLog,
  findUnavailableLogKeys,
  markLogSent,
  releaseLog,
} from '@/modules/notification/repositories/notification-log';
import { Injectable } from '@nestjs/common';

const HOUR = 3600_000;

const recipientSelect = {
  id: true,
  email: true,
  emailVerified: true,
  blockedAt: true,
  deletedAt: true,
  // every reminder is in the group „Připomínky akcí“ (PO-13)
  emailReminders: true,
} as const;

/** Starts whose e-mail sent `hours` before is due now (see `isDue`). */
const dueStarts = (now: Date, hours: number): Prisma.EventWhereInput => ({
  startsAt: {
    gt: new Date(now.getTime() + (hours - REMINDER_GRACE_HOURS) * HOUR),
    lte: new Date(now.getTime() + hours * HOUR),
  },
});

/**
 * Published events with a reminder or an overview due now: starting 20–24 or
 * 44–48 hours from now. The domain makes the final decision (the minimum,
 * the recipients); the participant reminder shares the 24-hour window.
 */
export function eventRemindersWhere(now: Date): Prisma.EventWhereInput {
  return {
    status: 'published',
    OR: [dueStarts(now, PARTICIPANT_REMINDER_HOURS), dueStarts(now, 48)],
  };
}

@Injectable()
export class EventReminderRepository {
  constructor(private readonly prisma: PrismaService) {}

  findEventIds(
    now: Date,
    after: string | undefined,
  ): Promise<{ id: string }[]> {
    return this.prisma.event.findMany({
      where: {
        ...eventRemindersWhere(now),
        ...(after && { id: { gt: after } }),
      },
      select: { id: true },
      orderBy: { id: 'asc' },
      take: 100,
    });
  }

  async findEvent(eventId: string): Promise<ReminderEvent | null> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: {
        id: true,
        title: true,
        startsAt: true,
        endsAt: true,
        address: true,
        status: true,
        visibility: true,
        promotedUntil: true,
        // the overview offers promoting only without one running (#104)
        promotions: {
          where: { refundedAt: null },
          select: { startsAt: true, endsAt: true, refundedAt: true },
        },
        minParticipants: true,
        offAppCount: true,
        maxParticipants: true,
        organizerUserId: true,
        organizer: { select: recipientSelect },
        participations: {
          where: { status: 'approved' },
          orderBy: { id: 'asc' },
          select: {
            approvedAt: true,
            createdAt: true,
            user: { select: recipientSelect },
          },
        },
        // the organizer's reminders count the undecided requests (#465)
        _count: {
          select: { participations: { where: { status: 'pending' } } },
        },
      },
    });
    if (!event) return null;
    const { _count, ...rest } = event;
    return { ...rest, pendingRequests: _count.participations };
  }

  findUnavailableKeys(eventId: string, now: Date): Promise<Set<string>> {
    return findUnavailableLogKeys(this.prisma, eventId, now);
  }

  claim(
    event: Pick<ReminderEvent, 'id' | 'startsAt'>,
    reminder: EventReminder,
    now: Date,
  ): Promise<string | null> {
    return claimLog(
      this.prisma,
      {
        key: eventReminderKey(event, reminder),
        type: `event-reminder-${reminder.kind}`,
        eventId: event.id,
        userId: reminder.userId,
      },
      now,
    );
  }

  /** The participant's or the organizer's reminder in the centre (PO-13, #552). */
  async createInApp(userId: string, message: InAppMessage): Promise<void> {
    await this.prisma.notification.create({ data: { userId, ...message } });
  }

  markSent(key: string, claimToken: string, now: Date): Promise<void> {
    return markLogSent(this.prisma, key, claimToken, now);
  }

  release(key: string, claimToken: string): Promise<void> {
    return releaseLog(this.prisma, key, claimToken);
  }
}
