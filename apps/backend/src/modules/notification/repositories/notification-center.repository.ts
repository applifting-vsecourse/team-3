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
} as const satisfies Record<keyof EmailPreferences, true>;

/**
 * The centre (#86): every query is scoped to its recipient, so nobody can
 * read or mark somebody else's upozornění, not even by guessing an id.
 */
@Injectable()
export class NotificationCenterRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** The e-mail settings (PO-13); null when the user is gone. */
  findEmailPreferences(userId: string): Promise<EmailPreferences | null> {
    return this.prisma.user.findUnique({
      where: { id: userId },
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
    return this.prisma.notification.findMany({
      where: { userId, ...after },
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

  countUnread(userId: string): Promise<number> {
    return this.prisma.notification.count({ where: { userId, readAt: null } });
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
