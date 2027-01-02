import { PrismaService } from '@/core/prisma/prisma.service';
import { Prisma } from '@/generated/prisma/client';
import { EmailPreferences } from '@/modules/notification/domain/email-preferences';
import { InAppType } from '@/modules/notification/domain/in-app';
import { Injectable } from '@nestjs/common';

/** One upozornění as its recipient reads it. */
export type StoredNotification = {
  id: string;
  type: InAppType;
  targetId: string;
  /** Whom the text names when it leads elsewhere (a request, a sign-up). */
  actorId: string | null;
  text: string;
  createdAt: Date;
  readAt: Date | null;
};

export const storedNotificationSelect = {
  id: true,
  type: true,
  targetId: true,
  actorId: true,
  text: true,
  createdAt: true,
  readAt: true,
} as const satisfies Record<keyof StoredNotification, true>;

/** A place in the list: the newest first, the id breaks a tie within one write. */
export type ListPosition = Pick<StoredNotification, 'id' | 'createdAt'>;

const emailPreferencesSelect = {
  emailReminders: true,
  emailEventUpdates: true,
  emailRequests: true,
  emailMessages: true,
  emailRecommendations: true,
} as const satisfies Record<keyof EmailPreferences, true>;

/**
 * The centre (#86): every query is scoped to its recipient, so nobody can
 * read or mark somebody else's upozornění, not even by guessing an id.
 */
@Injectable()
export class NotificationCenterRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The e-mail settings (PO-13); null when the user is gone, a deleted account too: its row
   * stays, anonymized (B-080), but an old e-mail's unsubscribe link has nothing to change.
   */
  findEmailPreferences(userId: string): Promise<EmailPreferences | null> {
    return this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: emailPreferencesSelect,
    });
  }

  /** Changes only the switches given, returns all of them. */
  updateEmailPreferences(
    userId: string,
    changes: Partial<EmailPreferences>,
  ): Promise<EmailPreferences> {
    return this.prisma.user.update({
      where: { id: userId },
      data: changes,
      select: emailPreferencesSelect,
    });
  }

  /**
   * The recipient's upozornění without those about someone the superadmin blocked (QA-A110):
   * a request from them that is no longer in any list, a profile that answers 404. Nor the older
   * ones about an event the superadmin hid (QA-A111): they would lead to „Akce není dostupná“
   * and hold the bell's number; „Akce už není dostupná“ itself stays. Left out, not deleted:
   * unblocking or restoring brings them back. A deleted account deletes them already (B-080).
   */
  private async visibleWhere(
    userId: string,
  ): Promise<Prisma.NotificationWhereInput> {
    const [blocked, hidden] = await Promise.all([
      this.prisma.user.findMany({
        where: { blockedAt: { not: null } },
        select: { id: true },
      }),
      this.prisma.event.findMany({
        where: { status: 'hidden' },
        select: { id: true },
      }),
    ]);
    const conditions: Prisma.NotificationWhereInput[] = [];
    if (blocked.length > 0) {
      const ids = blocked.map(({ id }) => id);
      conditions.push(
        // spelled out: NOT IN alone would drop the rows without an actor (NULL)
        { OR: [{ actorId: null }, { actorId: { notIn: ids } }] },
        { OR: [{ targetType: { not: 'user' } }, { targetId: { notIn: ids } }] },
      );
    }
    if (hidden.length > 0) {
      conditions.push({
        OR: [
          { targetType: { not: 'event' } },
          { targetId: { notIn: hidden.map(({ id }) => id) } },
          { type: { in: ['event_hidden', 'event_hidden_organizer'] } },
        ],
      });
    }
    return conditions.length > 0 ? { userId, AND: conditions } : { userId };
  }

  /** Where the user's own upozornění stands in the list; null when it is gone or not theirs. */
  findPosition(userId: string, id: string): Promise<ListPosition | null> {
    return this.prisma.notification.findFirst({
      where: { id, userId },
      select: { id: true, createdAt: true },
    });
  }

  /** The newest first, those after `after` and not newer than `until`. */
  async list(
    userId: string,
    limit: number,
    { after, until }: { after?: ListPosition; until?: Date } = {},
  ): Promise<StoredNotification[]> {
    const range: Prisma.NotificationWhereInput[] = [];
    if (until) range.push({ createdAt: { lte: until } });
    if (after) {
      range.push({
        OR: [
          { createdAt: { lt: after.createdAt } },
          { createdAt: after.createdAt, id: { lt: after.id } },
        ],
      });
    }
    const visible = await this.visibleWhere(userId);
    return this.prisma.notification.findMany({
      // AND, not a spread: what is visible has an OR of its own
      where: range.length > 0 ? { AND: [visible, ...range] } : visible,
      select: storedNotificationSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
  }

  async countUnread(userId: string): Promise<number> {
    return this.prisma.notification.count({
      where: { ...(await this.visibleWhere(userId)), readAt: null },
    });
  }

  /**
   * Marks the user's own among `ids` as read; one already read keeps its time. False when none
   * of them is theirs, whether they don't exist or belong to somebody else.
   */
  async markRead(userId: string, ids: string[], now: Date): Promise<boolean> {
    const own = { id: { in: ids }, userId };
    const { count } = await this.prisma.notification.updateMany({
      where: { ...own, readAt: null },
      data: { readAt: now },
    });
    if (count > 0) return true;
    return (await this.prisma.notification.count({ where: own })) > 0;
  }

  /** „Označit vše jako přečtené“: how many were unread. */
  async markAllRead(userId: string, now: Date): Promise<number> {
    const { count } = await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: now },
    });
    return count;
  }
}
