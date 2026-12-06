import { PrismaService } from '@/core/prisma/prisma.service';
import {
  BlockState,
  UserModerationDecision,
} from '@/modules/admin/domain/user-moderation';
import { Injectable } from '@nestjs/common';

type Decide = (state: BlockState) => UserModerationDecision;

/** A block that happened, with the upcoming events it deactivated (QA-A025). */
export type BlockResult = UserModerationDecision & {
  hiddenEventIds?: string[];
};

/** What the superadmin's „Správa“ lists (PO 26. 11.). */
export type AdminOverview = {
  hiddenEvents: {
    id: string;
    title: string;
    startsAt: Date;
    reason: string | null;
    hiddenAt: Date | null;
  }[];
  blockedUsers: {
    id: string;
    name: string;
    blockedAt: Date;
    reason: string | null;
  }[];
};

const OVERVIEW_TAKE = 100;

/** The reason a blocked organizer's event carries in the history and in „Správa“. */
export const BLOCKED_ORGANIZER_REASON = 'Organizátor je zablokovaný:';

/**
 * Blocking and unblocking users (PO 26. 11., B-063), each in one transaction under a row
 * lock on the user, with the history (`block_user`), and the superadmin's overview. Null when
 * there is no such user (or the account is deleted).
 */
@Injectable()
export class UserModerationRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Blocks the user, ends their sessions and writes `block_user` with the reason. Their
   * upcoming published events are deactivated in the same transaction, each with its own
   * `hide_event` (QA-A025: Meetup and Eventbrite unpublish a suspended organizer's events) —
   * otherwise people kept signing up for an organizer whose profile is gone. Unblocking leaves
   * them deactivated; the superadmin restores each one from „Správa“ if it should go on.
   */
  async blockUser(
    userId: string,
    adminId: string,
    reason: string,
    now: Date,
    decide: Decide,
  ): Promise<BlockResult | null> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "user" WHERE "id" = ${userId} FOR UPDATE`;
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { role: true, blockedAt: true, deletedAt: true },
      });
      if (!user || user.deletedAt) return null;
      const decision = decide({
        role: user.role,
        blockedAt: user.blockedAt,
        isSelf: userId === adminId,
      });
      if (!decision.ok) return decision;
      await tx.user.update({ where: { id: userId }, data: { blockedAt: now } });
      // signed out everywhere at once, not only refused on the next write
      await tx.session.deleteMany({ where: { userId } });
      await tx.moderationAction.create({
        data: {
          type: 'block_user',
          targetType: 'user',
          targetId: userId,
          reason,
          adminId,
        },
      });
      const events = await tx.event.findMany({
        where: {
          organizerUserId: userId,
          status: 'published',
          startsAt: { gt: now },
        },
        select: { id: true },
        orderBy: { id: 'asc' },
      });
      const hiddenEventIds: string[] = [];
      for (const { id } of events) {
        // the event's lock, as every event writer takes it (ADR: event lock), in id order
        await tx.$executeRaw`SELECT 1 FROM "event" WHERE "id" = ${id} FOR UPDATE`;
        const { count } = await tx.event.updateMany({
          where: { id, status: 'published' },
          data: { status: 'hidden' },
        });
        if (count === 0) continue;
        await tx.moderationAction.create({
          data: {
            type: 'hide_event',
            targetType: 'event',
            targetId: id,
            reason: `${BLOCKED_ORGANIZER_REASON} ${reason}`,
            adminId,
          },
        });
        hiddenEventIds.push(id);
      }
      return { ...decision, hiddenEventIds };
    });
  }

  /** Unblocks the user and marks the block as reverted, by whom and when. */
  async unblockUser(
    userId: string,
    adminId: string,
    now: Date,
    decide: Decide,
  ): Promise<UserModerationDecision | null> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM "user" WHERE "id" = ${userId} FOR UPDATE`;
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { role: true, blockedAt: true, deletedAt: true },
      });
      if (!user || user.deletedAt) return null;
      const decision = decide({
        role: user.role,
        blockedAt: user.blockedAt,
        isSelf: userId === adminId,
      });
      if (!decision.ok) return decision;
      await tx.user.update({
        where: { id: userId },
        data: { blockedAt: null },
      });
      await tx.moderationAction.updateMany({
        where: {
          type: 'block_user',
          targetType: 'user',
          targetId: userId,
          revertedAt: null,
        },
        data: { revertedAt: now, revertedById: adminId },
      });
      return decision;
    });
  }

  /** The deactivated events and the blocked users, newest first, with the reasons. */
  async overview(): Promise<AdminOverview> {
    const [events, users] = await Promise.all([
      this.prisma.event.findMany({
        where: { status: 'hidden' },
        select: { id: true, title: true, startsAt: true },
        orderBy: { updatedAt: 'desc' },
        take: OVERVIEW_TAKE,
      }),
      this.prisma.user.findMany({
        where: { blockedAt: { not: null }, deletedAt: null },
        select: { id: true, name: true, blockedAt: true },
        orderBy: { blockedAt: 'desc' },
        take: OVERVIEW_TAKE,
      }),
    ]);
    const actions = await this.prisma.moderationAction.findMany({
      where: {
        revertedAt: null,
        OR: [
          {
            type: 'hide_event',
            targetType: 'event',
            targetId: { in: events.map((event) => event.id) },
          },
          {
            type: 'block_user',
            targetType: 'user',
            targetId: { in: users.map((user) => user.id) },
          },
        ],
      },
      select: { targetId: true, reason: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
    // the latest action per target
    const latest = new Map<string, { reason: string; createdAt: Date }>();
    for (const action of actions) {
      if (!latest.has(action.targetId)) latest.set(action.targetId, action);
    }
    return {
      // newest deactivation first (README), not the event's last edit (review #441)
      hiddenEvents: events
        .map((event) => ({
          ...event,
          reason: latest.get(event.id)?.reason ?? null,
          hiddenAt: latest.get(event.id)?.createdAt ?? null,
        }))
        .sort(
          (a, b) => (b.hiddenAt?.getTime() ?? 0) - (a.hiddenAt?.getTime() ?? 0),
        ),
      blockedUsers: users.map((user) => ({
        id: user.id,
        name: user.name,
        blockedAt: user.blockedAt!,
        reason: latest.get(user.id)?.reason ?? null,
      })),
    };
  }
}
