import { PrismaService } from '@/core/prisma/prisma.service';
import type { Prisma } from '@/generated/prisma/client';
import {
  BlockRequest,
  BlockState,
  UserModerationDecision,
} from '@/modules/admin/domain/user-moderation';
import {
  closeOpenReports,
  upcomingEventTargets,
} from '@/modules/admin/repositories/report-resolution';
import { Injectable } from '@nestjs/common';

type Decide = (state: BlockState) => UserModerationDecision;

/**
 * Blocking and unblocking users (PO 26. 11., B-063), each in one transaction under a row
 * lock on the user, with the history (`block_user`). Null when
 * there is no such user (or the account is deleted).
 */
@Injectable()
export class UserModerationRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Blocks the user, ends their sessions, writes `block_user` with the reason and its kind and
   * resolves the open reports of the profile and of the upcoming events the block cancels or
   * deactivates (#71, Figma S-02b); reports on their groups, ratings and past events stay open. „Jen deaktivovat“ hides their upcoming published events in the same transaction, each
   * with its `hide_event` under the block, so unblocking brings them back; „Zrušit“ is the
   * service's, after this commits (the cancellation of a deleted account, with its e-mails).
   */
  async blockUser(
    userId: string,
    adminId: string,
    request: BlockRequest,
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
      await tx.user.update({ where: { id: userId }, data: { blockedAt: now } });
      // signed out everywhere at once, not only refused on the next write
      await tx.session.deleteMany({ where: { userId } });
      const reportCount = await closeOpenReports(
        tx,
        [
          { targetType: 'user', targetId: userId },
          ...(await upcomingEventTargets(tx, userId, now)),
        ],
        'resolved',
        adminId,
        now,
      );
      const block = await tx.moderationAction.create({
        data: {
          type: 'block_user',
          targetType: 'user',
          targetId: userId,
          reason: request.reason,
          reasonKind: request.reasonKind,
          adminId,
          reportCount,
        },
        select: { id: true },
      });
      if (request.upcoming === 'deactivate') {
        await this.deactivateUpcoming(
          tx,
          userId,
          block.id,
          request.reason,
          adminId,
          now,
        );
      }
      return decision;
    });
  }

  /** „Jen deaktivovat“: the upcoming published events hidden quietly, under the block. */
  private async deactivateUpcoming(
    tx: Prisma.TransactionClient,
    userId: string,
    blockId: string,
    reason: string,
    adminId: string,
    now: Date,
  ): Promise<void> {
    const events = await tx.event.findMany({
      where: {
        organizerUserId: userId,
        status: 'published',
        startsAt: { gt: now },
      },
      select: { id: true },
    });
    if (events.length === 0) return;
    const ids = events.map(({ id }) => id);
    await tx.event.updateMany({
      where: { id: { in: ids }, status: 'published' },
      data: { status: 'hidden' },
    });
    await tx.moderationAction.createMany({
      data: ids.map((id) => ({
        type: 'hide_event' as const,
        targetType: 'event' as const,
        targetId: id,
        reason,
        adminId,
        parentId: blockId,
      })),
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
      const blocks = await tx.moderationAction.findMany({
        where: {
          type: 'block_user',
          targetType: 'user',
          targetId: userId,
          revertedAt: null,
        },
        select: { id: true },
      });
      await tx.moderationAction.updateMany({
        where: { id: { in: blocks.map(({ id }) => id) } },
        data: { revertedAt: now, revertedById: adminId },
      });
      await this.restoreDeactivated(
        tx,
        blocks.map(({ id }) => id),
        adminId,
        now,
      );
      return decision;
    });
  }

  /**
   * The events „Jen deaktivovat“ hid with the block come back with the unblocking (#71): those
   * still hidden by it and not restored by hand meanwhile. A cancelled one stays cancelled.
   */
  private async restoreDeactivated(
    tx: Prisma.TransactionClient,
    blockIds: string[],
    adminId: string,
    now: Date,
  ): Promise<void> {
    if (blockIds.length === 0) return;
    const hidden = await tx.moderationAction.findMany({
      where: {
        parentId: { in: blockIds },
        type: 'hide_event',
        revertedAt: null,
      },
      select: { id: true, targetId: true },
    });
    if (hidden.length === 0) return;
    await tx.event.updateMany({
      where: {
        id: { in: hidden.map(({ targetId }) => targetId) },
        status: 'hidden',
      },
      data: { status: 'published' },
    });
    await tx.moderationAction.updateMany({
      where: { id: { in: hidden.map(({ id }) => id) } },
      data: { revertedAt: now, revertedById: adminId },
    });
  }

  /**
   * „Co se stane“ of the block dialog (#71, Figma S-02b): the upcoming events they organize and
   * how many people are signed up (those a cancellation e-mails), the groups they run, and the
   * open reports a block resolves. Null when there is no such user.
   */
  async blockPreview(userId: string, now: Date): Promise<BlockPreview | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, email: true, deletedAt: true },
    });
    if (!user || user.deletedAt) return null;
    const [events, groups, targets] = await Promise.all([
      this.prisma.event.findMany({
        where: {
          organizerUserId: userId,
          status: 'published',
          startsAt: { gt: now },
        },
        select: {
          _count: {
            select: {
              participations: {
                where: { status: { in: ['approved', 'pending'] } },
              },
            },
          },
        },
      }),
      this.prisma.groupMember.findMany({
        where: {
          userId,
          role: 'admin',
          status: 'active',
          group: { status: 'active' },
        },
        select: {
          group: {
            select: {
              id: true,
              name: true,
              _count: { select: { members: { where: { status: 'active' } } } },
            },
          },
        },
        orderBy: { group: { name: 'asc' } },
      }),
      upcomingEventTargets(this.prisma, userId, now),
    ]);
    const openReports = await this.prisma.report.count({
      where: {
        status: 'open',
        OR: [{ targetType: 'user', targetId: userId }, ...targets],
      },
    });
    return {
      name: user.name,
      email: user.email,
      upcomingEvents: events.length,
      signedUp: events.reduce(
        (sum, event) => sum + event._count.participations,
        0,
      ),
      groups: groups.map(({ group }) => ({
        id: group.id,
        name: group.name,
        members: group._count.members,
      })),
      openReports,
    };
  }
}

export type BlockPreview = {
  name: string;
  /** For the blocked user's e-mail; not in the API's answer. */
  email: string;
  upcomingEvents: number;
  signedUp: number;
  groups: { id: string; name: string; members: number }[];
  openReports: number;
};
