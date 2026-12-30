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
  text: string;
  createdAt: Date;
  readAt: Date | null;
};

const emailPreferencesSelect = {
  emailReminders: true,
  emailEventUpdates: true,
  emailRequests: true,
  emailMessages: true,
  emailRecommendations: true,
  emailRecap: true,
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

  /**
   * The newest first (the id breaks a tie within one write). `beforeId`: the page after that
   * upozornění of the user's own, for the history; one that is gone (cleaned up meanwhile, or
   * not theirs) has no page after it, so the result is empty, never someone else's.
   */
  async list(
    userId: string,
    limit: number,
    beforeId?: string,
  ): Promise<StoredNotification[]> {
    let after: Prisma.NotificationWhereInput = {};
    if (beforeId) {
      const cursor = await this.prisma.notification.findFirst({
        where: { id: beforeId, userId },
        select: { createdAt: true },
      });
      if (!cursor) return [];
      after = {
        OR: [
          { createdAt: { lt: cursor.createdAt } },
          { createdAt: cursor.createdAt, id: { lt: beforeId } },
        ],
      };
    }
    const visible = await this.visibleWhere(userId);
    return this.prisma.notification.findMany({
      where: beforeId ? { AND: [visible, after] } : visible,
      select: {
        id: true,
        type: true,
        targetId: true,
        text: true,
        createdAt: true,
        readAt: true,
      },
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
   * Marks one as read; one already read keeps its time. False when the user
   * has no such upozornění, whether it doesn't exist or isn't theirs.
   */
  async markRead(userId: string, id: string, now: Date): Promise<boolean> {
    const { count } = await this.prisma.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: now },
    });
    if (count > 0) return true;
    return (
      (await this.prisma.notification.count({ where: { id, userId } })) > 0
    );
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
